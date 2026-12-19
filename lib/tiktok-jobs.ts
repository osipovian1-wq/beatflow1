import 'server-only';

import { stat, rm } from 'node:fs/promises';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { logEvent } from '@/lib/history';
import { probe } from '@/lib/tiktok-video';
import { withMediaJobLock } from '@/lib/jobs';
import {
  downloadTikTokRender,
  getTikTokCreatorInfo,
  initializeTikTokVideoPost,
  uploadTikTokVideoFile,
} from '@/lib/tiktok';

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
    let directory: string | null = null;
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
        throw new Error('Не найдено подтверждение прав на музыку для этой публикации.');
      }

      const creator = await getTikTokCreatorInfo(userId);
      if (!creator.privacy_level_options.includes(post.privacy_level)) {
        throw new Error('Выбранная приватность больше недоступна для этого TikTok-аккаунта. Обновите настройки публикации.');
      }
      const duration = Number(beat.tt_duration_sec ?? post.video_duration_sec ?? 0);
      if (!duration || duration > creator.max_video_post_duration_sec) {
        throw new Error('Длительность видео не соответствует лимиту TikTok-аккаунта (' +
          creator.max_video_post_duration_sec + ' сек.).');
      }

      const downloaded = await downloadTikTokRender(post.video_path);
      directory = downloaded.directory;
      const info = await stat(downloaded.localPath);
      if (!info.size) throw new Error('Файл TikTok-видео пустой.');
      const media = await probe(downloaded.localPath);
      if (!media.hasAudio || !media.width || !media.height) {
        throw new Error('TikTok принимает только корректное видео со звуком.');
      }
      if (media.duration > creator.max_video_post_duration_sec) {
        throw new Error('Длительность видео превышает лимит аккаунта TikTok (' +
          creator.max_video_post_duration_sec + ' сек.).');
      }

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
        videoSize: info.size,
      });

      const { error: publishIdError } = await admin.from('tiktok_posts')
        .update({ publish_id: initialized.publish_id, status: 'uploading' } as never)
        .eq('id', post.id).eq('user_id', userId);
      if (publishIdError) throw new Error(publishIdError.message);

      await uploadTikTokVideoFile(initialized.upload_url, downloaded.localPath, info.size);

      const { error: processingError } = await admin.from('tiktok_posts')
        .update({ status: 'processing', fail_reason: null } as never)
        .eq('id', post.id).eq('user_id', userId);
      if (processingError) throw new Error(processingError.message);

      await logEvent(userId, post.beat_id, 'tiktok_publish_processing',
        'Видео передано TikTok и обрабатывается.',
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
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    }
  });
}
