import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';

export type HistoryEvent =
  | 'beat_uploaded'
  | 'beat_formatted'
  | 'beat_edited'
  | 'youtube_started'
  | 'youtube_uploading'
  | 'youtube_processing'
  | 'youtube_published'
  | 'youtube_error'
  | 'youtube_manual_prepared'
  | 'tiktok_started'
  | 'tiktok_ready'
  | 'tiktok_downloaded'
  | 'tiktok_error'
  | 'tiktok_auto_cleaned'
  | 'beat_audio_auto_cleaned'
  | 'youtube_connected'
  | 'youtube_disconnected'
  | 'tiktok_connected'
  | 'tiktok_disconnected'
  | 'tiktok_publish_started'
  | 'tiktok_publish_processing'
  | 'tiktok_published'
  | 'tiktok_publish_error';

export async function logEvent(
  userId: string,
  beatId: string | null,
  event: HistoryEvent,
  message: string,
  meta: Record<string, unknown> = {},
) {
  const { error } = await supabaseAdmin()
    .from('history')
    .insert({ user_id: userId, beat_id: beatId, event, message, meta } as never);
  if (error) console.error('[history] не удалось записать событие', event, error.message);
}
