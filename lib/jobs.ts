import 'server-only';
import { mkdtemp, rm, writeFile, readFile, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { logEvent } from '@/lib/history';
import { cleanupAfterDistribution } from '@/lib/free-tier';
import { composeDescription, youtubeTags } from '@/lib/beat-text';
import {
  findFont, normalizeSettings, probe, renderTikTok, wrapTitle, type TikTokSettings,
} from '@/lib/tiktok-video';
import { renderYouTubeVideo, extractThumbnail } from '@/lib/youtube-video';
import { checkRemote, friendlyYouTubeError, uploadToYouTube } from '@/lib/youtube';
import type { Beat, Privacy } from '@/lib/types';

const sb = () => supabaseAdmin();
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// Render runs on one small Render instance. Keep downloads/FFmpeg work serial so two
// releases cannot each consume the instance's memory at the same time.
let mediaJobQueue: Promise<void> = Promise.resolve();

export async function withMediaJobLock<T>(beatId: string, work: () => Promise<T>): Promise<T> {
  const previous = mediaJobQueue;
  let release!: () => void;
  mediaJobQueue = new Promise<void>((resolve) => { release = resolve; });
  let heartbeatWrite: Promise<void> = Promise.resolve();
  const heartbeat = setInterval(() => {
    heartbeatWrite = heartbeatWrite.then(() => update(beatId, {})).catch((e) => {
      console.warn('[jobs] heartbeat', (e as Error).message);
    });
  }, 30_000);
  try {
    await previous;
    return await work();
  } finally {
    clearInterval(heartbeat);
    await heartbeatWrite;
    release();
  }
}

/** Mark work abandoned after a process crash instead of leaving a permanent spinner. */
export async function recoverStaleJobs(beat: Beat): Promise<boolean> {
  const lastUpdate = Date.parse(beat.updated_at);
  if (!Number.isFinite(lastUpdate)) return false;
  const idleMs = Date.now() - lastUpdate;
  let recovered = false;

  if (['pending', 'rendering'].includes(beat.tt_status) && idleMs > 5 * 60_000) {
    const message = 'Рендер был прерван: сервер перезапустился или задача зависла. Запустите создание видео ещё раз.';
    await update(beat.id, { tt_status: 'error', tt_error: message });
    await logEvent(beat.user_id, beat.id, 'tiktok_error', message);
    recovered = true;
  }

  const ytTimeout = beat.yt_status === 'uploading' ? 30 * 60_000 : 5 * 60_000;
  if (['pending', 'preparing', 'uploading'].includes(beat.yt_status) && idleMs > ytTimeout) {
    const message = 'Подготовка или загрузка была прервана: сервер перезапустился либо задача зависла. Повторите публикацию.';
    await update(beat.id, {
      yt_status: 'error',
      yt_error: message,
      yt_finished_at: new Date().toISOString(),
    });
    await logEvent(beat.user_id, beat.id, 'youtube_error', message);
    recovered = true;
  }

  return recovered;
}

async function download(bucket: string, path: string, dest: string) {
  const storage = sb().storage.from(bucket);
  const { data, error } = await storage.createSignedUrl(path, 60);
  if (error || !data?.signedUrl) {
    throw new Error(`Не удалось получить ссылку на файл из хранилища (${bucket}): ${error?.message ?? 'пусто'}`);
  }
  const response = await fetch(data.signedUrl);
  if (!response.ok || !response.body) {
    throw new Error(`Не удалось скачать файл из хранилища (${bucket}): HTTP ${response.status}`);
  }
  await pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
    createWriteStream(dest),
  );
}

async function loadBeat(beatId: string, userId: string): Promise<Beat> {
  const { data, error } = await sb().from('beats').select('*').eq('id', beatId).eq('user_id', userId).single();
  if (error || !data) throw new Error('Бит не найден');
  return data as unknown as Beat;
}

async function update(beatId: string, patch: Record<string, unknown>) {
  const { error } = await sb().from('beats').update({ ...patch, updated_at: new Date().toISOString() } as never).eq('id', beatId);
  if (error) console.error('[jobs] update beats', error.message);
}

/* ───────────────────────── TikTok ───────────────────────── */

/**
 * Атомарно «занимает» бит под рендер. Если рендер уже идёт (и не завис дольше 15 минут) — вернёт false,
 * так что двойной клик или повторный запрос не запустят второй FFmpeg.
 */
export async function claimTikTok(beatId: string, userId: string, settings: TikTokSettings): Promise<boolean> {
  const { data } = await sb()
    .from('beats')
    .update({ tt_status: 'pending', tt_error: null, tt_settings: settings } as never)
    .eq('id', beatId)
    .eq('user_id', userId)
    .neq('audio_path', '')
    .or(`tt_status.in.(idle,ready,error),and(tt_status.in.(pending,rendering),updated_at.lt.${minutesAgo(15)})`)
    .select('id');
  return (data?.length ?? 0) > 0;
}

export async function runTikTokJob(beatId: string, userId: string) {
  const dir = await mkdtemp(join(tmpdir(), 'bf-tt-'));
  try {
    await withMediaJobLock(beatId, async () => {
    const beat = await loadBeat(beatId, userId);
    const settings = normalizeSettings(beat.tt_settings);
    await update(beatId, { tt_status: 'rendering' });
    await logEvent(userId, beatId, 'tiktok_started', 'Началось создание TikTok-видео', { settings });

    const audio = join(dir, 'audio' + (extname(beat.audio_path) || '.mp3'));
    const cover = join(dir, 'cover' + (extname(beat.cover_path) || '.jpg'));
    const out = join(dir, 'tiktok.mp4');
    await download('audio', beat.audio_path, audio);
    await download('covers', beat.cover_path, cover);

    const p = await probe(audio);
    if (!p.hasAudio || p.duration <= 0) throw new Error('В загруженном файле не найдена аудиодорожка.');

    const textFile = join(dir, 'title.txt');
    await writeFile(textFile, wrapTitle(settings.overlayText === undefined ? beat.title : settings.overlayText), 'utf8');
    const font = findFont();
    if (settings.showText && !font) {
      throw new Error('На сервере не найден шрифт для текста. Установите fonts-dejavu-core или задайте FONT_PATH.');
    }

    let heartbeatAt = Date.now();
    let heartbeatWrite: Promise<void> = Promise.resolve();
    await renderTikTok({
      coverPath: cover, audioPath: audio, outPath: out, audioDuration: p.duration, settings, textFile, fontPath: font,
    }, () => {
      if (Date.now() - heartbeatAt < 30_000) return;
      heartbeatAt = Date.now();
      heartbeatWrite = heartbeatWrite.then(() => update(beatId, {}));
    });
    await heartbeatWrite;

    const result = await probe(out);
    if (result.width !== 1080 || result.height !== 1920 || !result.hasAudio) {
      throw new Error('Проверка итогового видео не пройдена (размер или звук).');
    }

    const version = beat.tt_version + 1;
    const videoPath = `${userId}/${beatId}/tiktok-v${version}.mp4`;
    const buf = await readFile(out);
    const up = await sb().storage.from('videos').upload(videoPath, buf, { contentType: 'video/mp4', upsert: false });
    if (up.error) throw new Error(`Не удалось сохранить видео: ${up.error.message}`);

    if (beat.tt_video_path) await sb().storage.from('videos').remove([beat.tt_video_path]);
    await update(beatId, {
      tt_status: 'ready',
      tt_video_path: videoPath,
      tt_version: version,
      tt_error: null,
      tt_created_at: new Date().toISOString(),
      tt_duration_sec: result.duration,
      audio_duration: p.duration,
    });
    await logEvent(userId, beatId, 'tiktok_ready', `TikTok-видео создано (${result.duration.toFixed(1)} с, 1080×1920)`, {
      version, duration: result.duration,
    });
    });
  } catch (e) {
    const msg = (e as Error).message;
    console.error('[tiktok]', msg);
    await update(beatId, { tt_status: 'error', tt_error: msg.slice(0, 600) });
    await logEvent(userId, beatId, 'tiktok_error', `Ошибка создания TikTok-видео: ${msg.slice(0, 300)}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/* ───────────────────────── YouTube (API) ───────────────────────── */

export async function claimYouTube(beatId: string, userId: string, confirmRepublish: boolean): Promise<boolean> {
  const busy = 'pending,preparing,uploading,processing';
  const conds = [
    'yt_status.in.(idle,error)',
    'and(yt_status.eq.pending,yt_method.eq.tunetotube_manual)',
    `and(yt_status.in.(${busy}),updated_at.lt.${minutesAgo(30)})`,
  ];
  if (confirmRepublish) conds.push('yt_status.eq.published');
  const { data } = await sb()
    .from('beats')
    .update({
      yt_status: 'pending', yt_method: 'youtube_api', yt_error: null,
      yt_started_at: new Date().toISOString(), yt_finished_at: null,
    } as never)
    .eq('id', beatId)
    .eq('user_id', userId)
    .neq('audio_path', '')
    .or(conds.join(','))
    .select('id');
  return (data?.length ?? 0) > 0;
}

export async function runYouTubeJob(beatId: string, userId: string, privacy: Privacy) {
  const dir = await mkdtemp(join(tmpdir(), 'bf-yt-'));
  let heartbeatWrite: Promise<void> = Promise.resolve();
  const heartbeat = setInterval(() => {
    heartbeatWrite = heartbeatWrite.then(() => update(beatId, {})).catch((e) => {
      console.warn('[youtube] heartbeat', (e as Error).message);
    });
  }, 30_000);
  try {
    const beat = await loadBeat(beatId, userId);
    await update(beatId, { yt_status: 'preparing' });
    await logEvent(userId, beatId, 'youtube_started', 'Началась публикация на YouTube', { privacy });

    const video = join(dir, 'youtube.mp4');
    const thumb = join(dir, 'thumb.jpg');
    const thumbPath = await withMediaJobLock(beatId, async () => {
      const audio = join(dir, 'audio' + (extname(beat.audio_path) || '.mp3'));
      const cover = join(dir, 'cover' + (extname(beat.cover_path) || '.jpg'));
      await download('audio', beat.audio_path, audio);
      await download('covers', beat.cover_path, cover);

      let heartbeatAt = Date.now();
      let heartbeatWrite: Promise<void> = Promise.resolve();
      await renderYouTubeVideo(cover, audio, video, () => {
        if (Date.now() - heartbeatAt < 30_000) return;
        heartbeatAt = Date.now();
        heartbeatWrite = heartbeatWrite.then(() => update(beatId, {}));
      });
      await heartbeatWrite;

      try {
        await extractThumbnail(video, thumb);
        if ((await stat(thumb)).size < 2 * 1024 * 1024) return thumb;
      } catch {
        /* миниатюра необязательна */
      }
      return undefined;
    });

    await update(beatId, { yt_status: 'uploading' });
    await logEvent(userId, beatId, 'youtube_uploading', 'Видео собрано, идёт загрузка на YouTube');
    const { videoId, thumbnailWarning } = await uploadToYouTube({
      userId,
      videoPath: video,
      thumbnailPath: thumbPath,
      title: beat.title,
      description: composeDescription(beat),
      tags: youtubeTags(beat.tags),
      privacy,
    });
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    await update(beatId, { yt_status: 'processing', yt_video_id: videoId, yt_url: url });
    await logEvent(userId, beatId, 'youtube_processing', 'Видео загружено, YouTube его обрабатывает', { videoId, thumbnailWarning });

    // Ждём окончания обработки до ~4 минут; если не успеет — статус дообновит GET /api/beats/:id.
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 10_000));
      const s = await checkRemote(userId, videoId);
      if (s.state === 'done') return await markPublished(beatId, userId, url, videoId);
      if (s.state === 'failed') throw new Error(s.reason);
    }
  } catch (e) {
    const msg = friendlyYouTubeError(e);
    console.error('[youtube]', (e as Error).message);
    await update(beatId, { yt_status: 'error', yt_error: msg.slice(0, 600), yt_finished_at: new Date().toISOString() });
    await logEvent(userId, beatId, 'youtube_error', msg.slice(0, 300));
  } finally {
    clearInterval(heartbeat);
    await heartbeatWrite;
    await rm(dir, { recursive: true, force: true });
  }
}

async function markPublished(beatId: string, userId: string, url: string, videoId: string) {
  await update(beatId, { yt_status: 'published', yt_finished_at: new Date().toISOString(), yt_error: null });
  await logEvent(userId, beatId, 'youtube_published', 'Видео опубликовано на YouTube', { url, videoId });
  await cleanupAfterDistribution(beatId, userId, 'youtube_api_published');
}

/** Для бита в статусе «Обработка»: спрашиваем YouTube, закончилась ли обработка. Вызывается при опросе статуса. */
export async function refreshYouTube(beat: Beat): Promise<void> {
  if (beat.yt_status !== 'processing' || !beat.yt_video_id || beat.yt_method !== 'youtube_api') return;
  try {
    const s = await checkRemote(beat.user_id, beat.yt_video_id);
    if (s.state === 'done') await markPublished(beat.id, beat.user_id, beat.yt_url!, beat.yt_video_id);
    else if (s.state === 'failed') {
      await update(beat.id, { yt_status: 'error', yt_error: s.reason, yt_finished_at: new Date().toISOString() });
      await logEvent(beat.user_id, beat.id, 'youtube_error', s.reason ?? 'YouTube не обработал видео');
    }
  } catch (e) {
    console.warn('[youtube] refresh', (e as Error).message);
  }
}
