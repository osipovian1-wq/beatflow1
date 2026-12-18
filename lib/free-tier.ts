import 'server-only';

import { logEvent } from '@/lib/history';
import { supabaseAdmin } from '@/lib/supabase/admin';

type OldTikTokVideo = {
  id: string;
  user_id: string;
  title: string;
  tt_video_path: string;
  tt_version: number;
};

type OldBeatAudio = {
  id: string;
  user_id: string;
  title: string;
  audio_path: string;
  audio_size: number;
};

const intEnv = (name: string, fallback: number) => {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
const boolEnv = (name: string, fallback: boolean) => {
  const value = process.env[name]?.trim().toLowerCase();
  if (!value) return fallback;
  if (['true', '1', 'yes', 'on'].includes(value)) return true;
  if (['false', '0', 'no', 'off'].includes(value)) return false;
  return fallback;
};

export const freeTierConfig = () => ({
  enabled: boolEnv('FREE_TIER_MODE', true),
  tiktokRetentionDays: intEnv('TIKTOK_RETENTION_DAYS', 30),
  beatAudioRetentionDays: intEnv('BEAT_AUDIO_RETENTION_DAYS', 180),
  historyRetentionDays: intEnv('HISTORY_RETENTION_DAYS', 180),
  cleanupIntervalMinutes: intEnv('CLEANUP_INTERVAL_MINUTES', 360),
  batchSize: intEnv('CLEANUP_BATCH_SIZE', 25),
});

let lastRunAt = 0;
let running: Promise<void> | null = null;

export function maybeRunFreeTierCleanup(reason = 'scheduled') {
  const cfg = freeTierConfig();
  if (!cfg.enabled) return Promise.resolve();
  if (running) return running;
  if (Date.now() - lastRunAt < cfg.cleanupIntervalMinutes * 60_000) return Promise.resolve();

  lastRunAt = Date.now();
  running = cleanup(reason)
    .catch((error) => console.error('[free-tier-cleanup]', (error as Error).message))
    .finally(() => { lastRunAt = Date.now(); running = null; });
  return running;
}

async function cleanup(reason: string) {
  const cfg = freeTierConfig();
  const admin = supabaseAdmin();
  const videoCutoff = new Date(Date.now() - cfg.tiktokRetentionDays * 86_400_000).toISOString();
  const audioCutoff = new Date(Date.now() - cfg.beatAudioRetentionDays * 86_400_000).toISOString();
  const historyCutoff = new Date(Date.now() - cfg.historyRetentionDays * 86_400_000).toISOString();

  // Expire generated TikTok MP4s after 30 days. Source audio and covers stay untouched here.
  const { data: oldVideoRows, error: videoError } = await admin.from('beats')
    .select('id,user_id,title,tt_video_path,tt_version')
    .eq('tt_status', 'ready')
    .not('tt_video_path', 'is', null)
    .lt('tt_created_at', videoCutoff)
    .order('tt_created_at', { ascending: true })
    .limit(cfg.batchSize);
  if (videoError) throw new Error(videoError.message);

  // Supabase's generated table type may infer this query as never[]; the selected fields are explicit above.
  const oldVideos = (oldVideoRows ?? []) as unknown as OldTikTokVideo[];
  for (const beat of oldVideos) {
    const path = beat.tt_video_path;
    if (!path) continue;

    // Detach first so a new render cannot race with deletion of the old MP4.
    const detached = await admin.from('beats').update({
      tt_status: 'idle',
      tt_video_path: null,
      tt_created_at: null,
      tt_error: 'TikTok-видео удалено автоматически через ' + cfg.tiktokRetentionDays + ' дней для экономии места. Исходный бит и обложка сохранены; видео можно создать заново.',
      updated_at: new Date().toISOString(),
    } as never)
      .eq('id', beat.id)
      .eq('tt_status', 'ready')
      .eq('tt_video_path', path)
      .select('id');
    if (detached.error || !detached.data?.length) continue;

    const removed = await admin.storage.from('videos').remove([path]);
    if (removed.error) {
      // Restore the pointer only if nobody has started a new render in the meantime.
      await admin.from('beats').update({
        tt_status: 'ready',
        tt_video_path: path,
        tt_error: 'Автоматическая очистка TikTok-видео не удалась: ' + removed.error.message,
        updated_at: new Date().toISOString(),
      } as never).eq('id', beat.id).eq('tt_status', 'idle').is('tt_video_path', null);
      console.warn('[free-tier-cleanup] video remove', path, removed.error.message);
      continue;
    }

    await logEvent(
      beat.user_id,
      beat.id,
      'tiktok_auto_cleaned',
      'Автоочистка: TikTok-видео удалено для «' + beat.title + '»',
      { reason, retention_days: cfg.tiktokRetentionDays, tt_version: beat.tt_version },
    );
  }

  // Remove source audio only after 180 days. Keep the release card and cover.
  // Active TikTok/YouTube jobs are excluded, and claimTikTok/claimYouTube reject empty audio_path.
  const { data: oldAudioRows, error: audioError } = await admin.from('beats')
    .select('id,user_id,title,audio_path,audio_size')
    .neq('audio_path', '')
    .lt('created_at', audioCutoff)
    .neq('tt_status', 'pending')
    .neq('tt_status', 'rendering')
    .neq('yt_status', 'pending')
    .neq('yt_status', 'preparing')
    .neq('yt_status', 'uploading')
    .neq('yt_status', 'processing')
    .order('created_at', { ascending: true })
    .limit(cfg.batchSize);
  if (audioError) throw new Error(audioError.message);

  const oldAudio = (oldAudioRows ?? []) as unknown as OldBeatAudio[];
  for (const beat of oldAudio) {
    const path = beat.audio_path;
    if (!path) continue;

    const detached = await admin.from('beats').update({
      audio_path: '',
      audio_size: 0,
      updated_at: new Date().toISOString(),
    } as never)
      .eq('id', beat.id)
      .eq('audio_path', path)
      .neq('tt_status', 'pending')
      .neq('tt_status', 'rendering')
      .neq('yt_status', 'pending')
      .neq('yt_status', 'preparing')
      .neq('yt_status', 'uploading')
      .neq('yt_status', 'processing')
      .select('id');
    if (detached.error || !detached.data?.length) continue;

    const removed = await admin.storage.from('audio').remove([path]);
    if (removed.error) {
      // Restore the old path only if it is still empty; never overwrite a newer upload.
      await admin.from('beats').update({
        audio_path: path,
        audio_size: beat.audio_size,
        updated_at: new Date().toISOString(),
      } as never).eq('id', beat.id).eq('audio_path', '');
      console.warn('[free-tier-cleanup] audio remove', path, removed.error.message);
      continue;
    }

    await logEvent(
      beat.user_id,
      beat.id,
      'beat_audio_auto_cleaned',
      'Исходный аудиофайл «' + beat.title + '» автоматически удалён через ' + cfg.beatAudioRetentionDays + ' дней. Карточка релиза и обложка сохранены.',
      { reason, retention_days: cfg.beatAudioRetentionDays, bytes: beat.audio_size },
    );
  }

  // History is small metadata; expire old events after the configured retention period.
  const history = await admin.from('history').delete().lt('created_at', historyCutoff);
  if (history.error) console.warn('[free-tier-cleanup] history', history.error.message);
}
