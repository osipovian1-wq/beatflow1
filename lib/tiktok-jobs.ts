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
  private_account_confirmed: boolean;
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
      if (!post.music_rights_confirmed) {
        throw new Error('Не найдено подтверждение TikTok Music Usage Confirmation.');
      }

      const creator = await getTikTokCreatorInfo(userId);
      if (creator.can_post === false) throw new Error('TikTok сейчас не разрешает публикацию для этого аккаунта.');
      if (process.env.TIKTOK_CONTENT_POSTING_AUDITED !== 'true' &&
          (!post.private_account_confirmed || creator.privacy_level_options.includes('PUBLIC_TO_EVERYONE') || post.privacy_level !== 'SELF_ONLY')) {
        throw new Error('Для тестовой публикации нужен закрытый TikTok-аккаунт и режим «Только я».');
      }
      if (!creator.privacy_level_options.includes(post.privacy_level)) {
        throw new Error('Выбранная приватность больше недоступна для этого TikTok-аккаунта. Обновите настройки публикации.');
      }
      const duration = Number(beat.tt_duration_sec ?? post.video_duration_sec ?? 0);
      if (!duration || duration > creator.max_video_post_duration_sec) {
        throw new Error('Длительность видео не соответствует лимиту TikTok-аккаунта (' +
          creator.max_video_post_duration_sec + ' сек.).');
      }

      // Confirm the private object exists without downloading it into Render RAM.
      const { error: storageError } = await admin.storage.from('videos')
        .createSignedUrl(post.video_path, 60);
      if (storageError) throw new Error('Готовый TikTok-файл не найден в хранилище.');

      const { error: statusError } = await admin.from('tiktok_posts')
        .update({ status: 'uploading', fail_reason: null } as never)
        .eq('id', post.id).eq('user_id', userId).eq('status', 'queued');
      if (statusError) throw new Error(statusError.message);

      const initialized = await initializeTikTokVideoPost({
        userId,
        caption: post.caption,
        privacyLevel: post.privacy_level,
        disableComment: post.disable_comment || creator.comment_disabled,
        disableDuet: post.disable_duet || creator.duet_disabled,
        disableStitch: post.disable_stitch || creator.stitch_disabled,
        brandContentToggle: post.brand_content_toggle,
        brandOrganicToggle: post.brand_organic_toggle,
        videoUrl: createTikTokMediaUrl(post.id),
      });

      const { error: processingError } = await admin.from('tiktok_posts')
        .update({ publish_id: initialized.publish_id, status: 'processing', fail_reason: null } as never)
        .eq('id', post.id).eq('user_id', userId);
      if (processingError) throw new Error(processingError.message);

      await logEvent(userId, post.beat_id, 'tiktok_publish_processing',
        'TikTok получил защищённую ссылку на видео и обрабатывает публикацию.',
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
