import 'server-only';

import { logEvent } from '@/lib/history';
import { supabaseAdmin } from '@/lib/supabase/admin';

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
  const cutoff = new Date(Date.now() - cfg.tiktokRetentionDays * 86_400_000).toISOString();
  const historyCutoff = new Date(Date.now() - cfg.historyRetentionDays * 86_400_000).toISOString();

  const { data: oldVideos, error } = await admin.from('beats')
    .select('id,user_id,title,tt_video_path,tt_created_at,tt_version')
    .eq('tt_status', 'ready')
    .not('tt_video_path', 'is', null)
    .lt('tt_created_at', cutoff)
    .order('tt_created_at', { ascending: true })
    .limit(cfg.batchSize);
  if (error) throw new Error(error.message);

  for (const beat of oldVideos ?? []) {
    const path = beat.tt_video_path as string | null;
    if (!path) continue;
    // Only remove the generated MP4; original audio and cover are never touched.
    const removed = await admin.storage.from('videos').remove([path]);
    if (removed.error) {
      console.warn('[free-tier-cleanup] storage remove', path, removed.error.message);
      continue;
    }
    const message = `TikTok-видео удалено автоматически через ${cfg.tiktokRetentionDays} дней для экономии места. Оригинальный бит и обложка сохранены; видео можно создать заново.`;
    const updated = await admin.from('beats').update({
      tt_status: 'idle',
      tt_video_path: null,
      tt_created_at: null,
      tt_error: message,
    } as never).eq('id', beat.id).eq('tt_status', 'ready').eq('tt_video_path', path).select('id');
    if (updated.error || !updated.data?.length) {
      console.warn('[free-tier-cleanup] update beat', beat.id, updated.error?.message ?? 'record changed');
      continue;
    }
    await logEvent(
      beat.user_id as string,
      beat.id as string,
      'tiktok_auto_cleaned',
      `Автоочистка: TikTok-видео удалено для «${beat.title}»`,
      { reason, retention_days: cfg.tiktokRetentionDays, tt_version: beat.tt_version },
    );
  }

  // Keep history records recent; original beat records and source files are untouched.
  const history = await admin.from('history').delete().lt('created_at', historyCutoff);
  if (history.error) console.warn('[free-tier-cleanup] history', history.error.message);
}
