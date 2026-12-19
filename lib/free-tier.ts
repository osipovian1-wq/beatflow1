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


let cleanupSettingsCache: { enabled: boolean; expiresAt: number } | null = null;

export async function isAutoCleanupEnabled(): Promise<boolean> {
  if (!freeTierConfig().enabled) return false;
  if (cleanupSettingsCache && cleanupSettingsCache.expiresAt > Date.now()) return cleanupSettingsCache.enabled;
  try {
    const { data, error } = await supabaseAdmin().from('app_settings')
      .select('value').eq('key', 'auto_cleanup_enabled').maybeSingle();
    if (error) throw new Error(error.message);
    const setting = data as unknown as { value: unknown } | null;
    const enabled = setting ? setting.value === true : true;
    cleanupSettingsCache = { enabled, expiresAt: Date.now() + 15_000 };
    return enabled;
  } catch (error) {
    // Fail closed: a temporary database issue must never override an explicit opt-out.
    console.warn('[free-tier-cleanup] settings lookup', (error as Error).message);
    return false;
  }
}

export async function setAutoCleanupEnabled(enabled: boolean) {
  // app_settings is added by a migration and is not part of the checked-in generated DB types.
  const admin = supabaseAdmin() as unknown as {
    from: (table: string) => {
      upsert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    };
  };
  const { error } = await admin.from('app_settings').upsert({
    key: 'auto_cleanup_enabled',
    value: enabled,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  cleanupSettingsCache = { enabled, expiresAt: Date.now() + 15_000 };
}

export async function isStorageAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from('app_admins')
    .select('user_id').eq('user_id', userId).maybeSingle();
  if (error) {
    console.warn('[storage-admin] lookup', error.message);
    return false;
  }
  return Boolean(data);
}

let lastRunAt = 0;
let running: Promise<void> | null = null;

function startCleanup(reason: string): Promise<void> {
  if (running) return running;
  const task = cleanup(reason).finally(() => {
    lastRunAt = Date.now();
    running = null;
  });
  running = task;
  return task;
}

/** Background cleanup is throttled; the health check invokes it at most every six hours. */
export async function maybeRunFreeTierCleanup(reason = 'scheduled') {
  const cfg = freeTierConfig();
  if (!cfg.enabled || !(await isAutoCleanupEnabled())) return;
  if (running) return running;
  if (Date.now() - lastRunAt < cfg.cleanupIntervalMinutes * 60_000) return;

  lastRunAt = Date.now();
  running = cleanup(reason)
    .catch((error) => console.error('[free-tier-cleanup]', (error as Error).message))
    .finally(() => { lastRunAt = Date.now(); running = null; });
  return running;
}

/** User-triggered run bypasses the six-hour throttle but still shares the global job lock. */
export async function runFreeTierCleanupNow(reason = 'manual') {
  if (!freeTierConfig().enabled) return { enabled: false, alreadyRunning: false };
  if (running) {
    await running;
    return { enabled: true, alreadyRunning: true };
  }
  await startCleanup(reason);
  return { enabled: true, alreadyRunning: false };
}

async function cleanup(reason: string) {
  const cfg = freeTierConfig();
  const admin = supabaseAdmin();
  const videoCutoff = new Date(Date.now() - cfg.tiktokRetentionDays * 86_400_000).toISOString();
  const audioCutoff = new Date(Date.now() - cfg.beatAudioRetentionDays * 86_400_000).toISOString();
  const historyCutoff = new Date(Date.now() - cfg.historyRetentionDays * 86_400_000).toISOString();

  // Process multiple batches so one manual run can clear all expired videos.
  let videoRounds = 0;
  while (videoRounds < 100) {
    videoRounds += 1;
    const { data: oldVideoRows, error: videoError } = await admin.from('beats')
      .select('id,user_id,title,tt_video_path,tt_version')
      .eq('tt_status', 'ready')
      .not('tt_video_path', 'is', null)
      .lt('tt_created_at', videoCutoff)
      .order('tt_created_at', { ascending: true })
      .limit(cfg.batchSize);
    if (videoError) throw new Error(videoError.message);

    const oldVideos = (oldVideoRows ?? []) as unknown as OldTikTokVideo[];
    let removedVideos = 0;
    for (const beat of oldVideos) {
      const activePost = await admin.from('tiktok_posts').select('id')
        .eq('user_id', beat.user_id).eq('beat_id', beat.id)
        .in('status', ['queued', 'uploading', 'processing']).limit(1);
      if (activePost.error) throw new Error(activePost.error.message);
      if (activePost.data?.length) continue;
      const path = beat.tt_video_path;
      if (!path) continue;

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
        await admin.from('beats').update({
          tt_status: 'ready',
          tt_video_path: path,
          tt_error: 'Автоматическая очистка TikTok-видео не удалась: ' + removed.error.message,
          updated_at: new Date().toISOString(),
        } as never).eq('id', beat.id).eq('tt_status', 'idle').is('tt_video_path', null);
        console.warn('[free-tier-cleanup] video remove', path, removed.error.message);
        continue;
      }

      removedVideos += 1;
      await logEvent(
        beat.user_id,
        beat.id,
        'tiktok_auto_cleaned',
        'Автоочистка: TikTok-видео удалено для «' + beat.title + '»',
        { reason, retention_days: cfg.tiktokRetentionDays, tt_version: beat.tt_version },
      );
    }

    if (oldVideos.length < cfg.batchSize || removedVideos === 0) break;
  }

  // Process multiple batches of expired audio; active publication/render jobs remain excluded.
  let audioRounds = 0;
  while (audioRounds < 100) {
    audioRounds += 1;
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
    let removedAudio = 0;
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
        await admin.from('beats').update({
          audio_path: path,
          audio_size: beat.audio_size,
          updated_at: new Date().toISOString(),
        } as never).eq('id', beat.id).eq('audio_path', '');
        console.warn('[free-tier-cleanup] audio remove', path, removed.error.message);
        continue;
      }

      removedAudio += 1;
      await logEvent(
        beat.user_id,
        beat.id,
        'beat_audio_auto_cleaned',
        'Исходный аудиофайл «' + beat.title + '» автоматически удалён через ' + cfg.beatAudioRetentionDays + ' дней. Карточка релиза и обложка сохранены.',
        { reason, retention_days: cfg.beatAudioRetentionDays, bytes: beat.audio_size },
      );
    }

    if (oldAudio.length < cfg.batchSize || removedAudio === 0) break;
  }

  const history = await admin.from('history').delete().lt('created_at', historyCutoff);
  if (history.error) console.warn('[free-tier-cleanup] history', history.error.message);
}

/**
 * Clean the exact TikTok render and source audio only after both conditions
 * are true: that render was fully downloaded by the owner, and YouTube is
 * published. Version/path compare-and-set guards protect newer uploads/renders.
 */
export async function cleanupAfterDistribution(beatId: string, userId: string, reason = 'distribution') {
  if (!freeTierConfig().enabled || !(await isAutoCleanupEnabled())) return;

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin.from('beats')
      .select('id,user_id,title,audio_path,audio_size,tt_video_path,tt_status,tt_version,tt_created_at,yt_status')
      .eq('id', beatId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return;

    const beat = data as unknown as {
      id: string; user_id: string; title: string; audio_path: string; audio_size: number;
      tt_video_path: string | null; tt_status: string; tt_version: number;
      tt_created_at: string | null; yt_status: string;
    };
    if (beat.yt_status !== 'published') return;

    const activeTikTokPost = await admin.from('tiktok_posts').select('id')
      .eq('user_id', userId).eq('beat_id', beatId)
      .in('status', ['queued', 'uploading', 'processing']).limit(1);
    if (activeTikTokPost.error) throw new Error(activeTikTokPost.error.message);
    if (activeTikTokPost.data?.length) return;

    const { data: downloads, error: downloadError } = await admin.from('history')
      .select('id')
      .eq('user_id', userId)
      .eq('beat_id', beatId)
      .eq('event', 'tiktok_downloaded')
      .contains('meta', { version: beat.tt_version })
      .limit(1);
    if (downloadError) throw new Error(downloadError.message);
    if (!downloads?.length) return;

    if (beat.tt_video_path) {
      const videoPath = beat.tt_video_path;
      const detached = await admin.from('beats').update({
        tt_status: 'idle',
        tt_video_path: null,
        tt_created_at: null,
        tt_error: 'TikTok-видео автоматически очищено после скачивания и публикации на YouTube.',
        updated_at: new Date().toISOString(),
      } as never)
        .eq('id', beatId)
        .eq('user_id', userId)
        .eq('yt_status', 'published')
        .eq('tt_version', beat.tt_version)
        .eq('tt_video_path', videoPath)
        .in('tt_status', ['ready', 'idle', 'error'])
        .select('id');
      if (detached.error) throw new Error(detached.error.message);
      if (!detached.data?.length) return;

      const removed = await admin.storage.from('videos').remove([videoPath]);
      if (removed.error) {
        await admin.from('beats').update({
          tt_status: beat.tt_status,
          tt_video_path: videoPath,
          tt_created_at: beat.tt_created_at,
          tt_error: 'Не удалось автоматически удалить TikTok-видео: ' + removed.error.message,
          updated_at: new Date().toISOString(),
        } as never)
          .eq('id', beatId)
          .eq('user_id', userId)
          .eq('yt_status', 'published')
          .eq('tt_version', beat.tt_version)
          .eq('tt_status', 'idle')
          .is('tt_video_path', null);
        console.warn('[distribution-cleanup] video remove', videoPath, removed.error.message);
        return;
      }

      await logEvent(
        userId, beatId, 'tiktok_auto_cleaned',
        'TikTok MP4 автоматически удалён после скачивания и публикации на YouTube',
        { reason, version: beat.tt_version },
      );
    }

    if (!beat.audio_path) return;
    const audioPath = beat.audio_path;
    const audioDetached = await admin.from('beats').update({
      audio_path: '',
      audio_size: 0,
      tt_error: 'Исходный бит и TikTok MP4 автоматически удалены после скачивания TikTok-видео и публикации на YouTube. Карточка релиза, обложка и ссылка на YouTube сохранены.',
      updated_at: new Date().toISOString(),
    } as never)
      .eq('id', beatId)
      .eq('user_id', userId)
      .eq('yt_status', 'published')
      .eq('tt_version', beat.tt_version)
      .eq('audio_path', audioPath)
      .in('tt_status', ['idle', 'ready', 'error'])
      .select('id');
    if (audioDetached.error) throw new Error(audioDetached.error.message);
    if (!audioDetached.data?.length) return;

    const audioRemoved = await admin.storage.from('audio').remove([audioPath]);
    if (audioRemoved.error) {
      await admin.from('beats').update({
        audio_path: audioPath,
        audio_size: beat.audio_size,
        tt_error: 'Не удалось автоматически удалить исходный бит: ' + audioRemoved.error.message,
        updated_at: new Date().toISOString(),
      } as never)
        .eq('id', beatId)
        .eq('user_id', userId)
        .eq('yt_status', 'published')
        .eq('tt_version', beat.tt_version)
        .eq('audio_path', '');
      console.warn('[distribution-cleanup] audio remove', audioPath, audioRemoved.error.message);
      return;
    }

    await logEvent(
      userId, beatId, 'beat_audio_auto_cleaned',
      'Исходный бит автоматически удалён после скачивания TikTok-видео и публикации на YouTube. Карточка релиза, обложка и ссылка на YouTube сохранены.',
      { reason, version: beat.tt_version, bytes: beat.audio_size },
    );
  } catch (error) {
    console.error('[distribution-cleanup]', (error as Error).message);
  }
}
