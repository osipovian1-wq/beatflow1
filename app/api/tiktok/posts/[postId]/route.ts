import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getTikTokPostForUser, fetchTikTokPostStatus } from '@/lib/tiktok';
import { logEvent } from '@/lib/history';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ postId: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const { postId } = await params;
  try {
    const post = await getTikTokPostForUser(user.id, postId);
    if (!post) return NextResponse.json({ error: 'Публикация не найдена.' }, { status: 404 });

    let current = post;
    if (post.status === 'processing' && typeof post.publish_id === 'string' && post.publish_id) {
      const remote = await fetchTikTokPostStatus(user.id, post.publish_id);
      const remoteStatus = remote.status;
      if (remoteStatus === 'PUBLISH_COMPLETE') {
        const ids = (remote.publicaly_available_post_id ?? []).map(String);
        const { data, error } = await supabaseAdmin().from('tiktok_posts').update({
          status: 'published',
          public_post_ids: ids,
          published_at: new Date().toISOString(),
          fail_reason: null,
        } as never).eq('id', postId).eq('user_id', user.id).eq('status', 'processing')
          .select('*').maybeSingle();
        if (error) throw new Error(error.message);
        if (data) {
          current = data as unknown as Record<string, unknown>;
          await logEvent(user.id, String(post.beat_id), 'tiktok_published',
            'Видео опубликовано в TikTok.',
            { post_id: postId, publish_id: post.publish_id, public_post_ids: ids });
        }
      } else if (remoteStatus === 'FAILED') {
        const reason = remote.fail_reason || 'TikTok не смог опубликовать видео.';
        const { data, error } = await supabaseAdmin().from('tiktok_posts').update({
          status: 'failed', fail_reason: reason,
        } as never).eq('id', postId).eq('user_id', user.id).eq('status', 'processing')
          .select('*').maybeSingle();
        if (error) throw new Error(error.message);
        if (data) {
          current = data as unknown as Record<string, unknown>;
          await logEvent(user.id, String(post.beat_id), 'tiktok_publish_error',
            'TikTok отклонил публикацию: ' + reason,
            { post_id: postId, publish_id: post.publish_id });
        }
      }
    }

    return NextResponse.json({ post: current }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
