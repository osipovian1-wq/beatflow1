import 'server-only';

import { supabaseAdmin } from '@/lib/supabase/admin';
import { logEvent } from '@/lib/history';
import { withMediaJobLock } from '@/lib/jobs';
import { createTikTokMediaUrl } from '@/lib/tiktok-media';
import { getTikTokCreatorInfo, initializeTikTokVideoPost } from '@/lib/tiktok';

type PostRow = {
  id: string;
  user_id: string;
  beat_id: string;
  status: string;
  caption: string;
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
  brand_content_toggle: boolean;
  brand_organic_toggle: boolean;
  video_path: string;
  tt_version: number;
  video_duration_sec: number | null;
  music_rights_confirmed: boolean;
};

export async function runTikTokPostJob(postId: string, userId: string) {
  const admin = supabaseAdmin();
  const { data: postData, error: postError } = await admin.from('tiktok_posts')
    .select('*').eq('id', postId).eq('user_id', userId).maybeSingle();
  if (postError || !postData) {
    console.error('[tiktok-publish] post not found', postId, postError?.message);
    return;
  }
  const post = postData as unknown as PostRow;
  if (post.status !== 'queued') return;

  await withMediaJobLock(post.beat_id, async () => {
    try {
      const { data: beatData, error: beatError } = await admin.from('beats')
        .select('id,user_id,tt_status,tt_video_path,tt_version,tt_duration_sec')
        .eq('id', post.beat_id).eq('user_id', userId).maybeSingle();
      if (beatError || !beatData) throw new Error('Релиз не найден.');
      const beat = beatData as {
        id: string; user_id: string; tt_status: string;
        tt_video_path: string | null; tt_version: number; tt_duration_sec: number | null;
      };
      if (beat.tt_status !== 'ready' || !beat.tt_video_path ||
          beat.tt_video_path !== post.video_path || beat.tt_version !== post.tt_version) {
        throw new Error('TikTok-видео изменилось или уже очищено. Создайте актуальный рендер и отправьте его заново.');
      }

      const creator = await getTikTokCreatorInfo(userId);
      if (creator.can_post === false) {
        throw new Error('TikTok временно не разрешает этому аккаунту публиковать видео. Попробуйте позже.');
      }
      if (creator.can_post === false) throw new Error('TikTok сейчас не разрешает публикацию для этого аккаунта.');
      if (!creator.privacy_level_options.includes(post.privacy_level)) {
        throw new Error('Выбранная приватность больше недоступна для этого TikTok-аккаунта. Обновите настройки публикации.');
      }
      const duration = Number(beat.tt_duration_sec ?? post.video_duration_sec ?? 0);
      if (!duration || duration > creator.max_video_post_duration_sec) {
        throw new Error('Длительность видео не соответствует лимиту TikTok-аккаунта (' +
          creator.max_video_post_duration_sec + ' сек.).');
      }
      if (!post.music_rights_confirmed) {
        throw new Error('Не найдено подтверждение прав на музыку для этой публикации.');
      }

      const { error: statusError } = await admin.from('tiktok_posts')
        .update({ status: 'uploading', fail_reason: null } as never)
        .eq('id', post.id).eq('user_id', userId).eq('status', 'queued');
      if (statusError) throw new Error(statusError.message);

      // TikTok fetches this one-hour, HMAC-protected URL directly. The app streams
      // the private Supabase object without a redirect or loading the whole MP4 into RAM.
      const videoUrl = createTikTokMediaUrl(post.id);
      if (!post.music_rights_confirmed) throw new Error('Не подтверждены права на музыку и материалы.');
      const initialized = await initializeTikTokVideoPost({
        userId,
        caption: post.caption,
        privacyLevel: post.privacy_level,
        disableComment: post.disable_comment || creator.comment_disabled,
        disableDuet: post.disable_duet || creator.duet_disabled,
        disableStitch: post.disable_stitch || creator.stitch_disabled,
        brandContentToggle: post.brand_content_toggle,
        brandOrganicToggle: post.brand_organic_toggle,
        videoUrl,
      });

      const { error: processingError } = await admin.from('tiktok_posts')
        .update({ publish_id: initialized.publish_id, status: 'processing', fail_reason: null } as never)
        .eq('id', post.id).eq('user_id', userId);
      if (processingError) throw new Error(processingError.message);

      await logEvent(userId, post.beat_id, 'tiktok_publish_processing',
        'TikTok начал получать видео и обрабатывать публикацию.',
        { post_id: post.id, publish_id: initialized.publish_id, version: post.tt_version });
    } catch (error) {
      const message = (error as Error).message || 'Неизвестная ошибка публикации TikTok.';
      await admin.from('tiktok_posts').update({
        status: 'failed',
        fail_reason: message.slice(0, 1000),
      } as never).eq('id', post.id).eq('user_id', userId);
      await logEvent(userId, post.beat_id, 'tiktok_publish_error',
        'Ошибка публикации в TikTok: ' + message,
        { post_id: post.id, version: post.tt_version });
      console.error('[tiktok-publish]', post.id, message);
    }
  });
}
