import { NextResponse, after } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getTikTokCreatorInfo } from '@/lib/tiktok';
import { logEvent } from '@/lib/history';
import { runTikTokPostJob } from '@/lib/tiktok-jobs';

export const runtime = 'nodejs';
export const maxDuration = 300;

const PRIVACY = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  const body = await req.json().catch(() => null) as {
    caption?: unknown; privacyLevel?: unknown;
    disableComment?: unknown; disableDuet?: unknown; disableStitch?: unknown;
    brandContentToggle?: unknown; brandOrganicToggle?: unknown; confirmed?: unknown; musicRightsConfirmed?: unknown; privateAccountConfirmed?: unknown;
  } | null;

  if (body?.confirmed !== true) {
    return NextResponse.json({ error: 'Перед публикацией требуется явное подтверждение.' }, { status: 400 });
  }
  if (body.musicRightsConfirmed !== true) {
    return NextResponse.json({ error: 'Подтвердите, что у вас есть права на музыку и все материалы видео.' }, { status: 400 });
  }
  if (process.env.TIKTOK_CONTENT_POSTING_AUDITED !== 'true' && body.privateAccountConfirmed !== true) {
    return NextResponse.json({ error: 'Подтвердите, что ваш TikTok-аккаунт закрытый. До аудита приложения это обязательно.' }, { status: 400 });
  }
  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  if (!caption || caption.length > 2200) {
    return NextResponse.json({ error: 'Описание должно содержать от 1 до 2200 символов.' }, { status: 400 });
  }
  const privacyLevel = typeof body.privacyLevel === 'string' ? body.privacyLevel : '';
  if (!PRIVACY.includes(privacyLevel)) {
    return NextResponse.json({ error: 'Недопустимая настройка приватности.' }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const [{ data: beatData, error: beatError }, creator] = await Promise.all([
    admin.from('beats').select('id,user_id,title,tt_status,tt_video_path,tt_version,tt_duration_sec')
      .eq('id', id).eq('user_id', user.id).maybeSingle(),
    getTikTokCreatorInfo(user.id),
  ]);
  if (beatError || !beatData) return NextResponse.json({ error: 'Релиз не найден.' }, { status: 404 });
  const beat = beatData as {
    id: string; user_id: string; title: string; tt_status: string;
    tt_video_path: string | null; tt_version: number; tt_duration_sec: number | null;
  };
  if (beat.tt_status !== 'ready' || !beat.tt_video_path) {
    return NextResponse.json({ error: 'Сначала создайте и проверьте готовое TikTok-видео.' }, { status: 409 });
  }
  if (process.env.TIKTOK_CONTENT_POSTING_AUDITED !== 'true' && privacyLevel !== 'SELF_ONLY') {
    return NextResponse.json({ error: 'До прохождения аудита TikTok разрешён только режим «Только я».' }, { status: 403 });
  }
  if (creator.can_post === false) return NextResponse.json({ error: 'TikTok сейчас не разрешает этому аккаунту публикации.' }, { status: 429 });
  if (process.env.TIKTOK_CONTENT_POSTING_AUDITED !== 'true' &&
      (creator.privacy_level_options.includes('PUBLIC_TO_EVERYONE') || privacyLevel !== 'SELF_ONLY')) {
    return NextResponse.json({ error: 'Для тестовой публикации нужен закрытый TikTok-аккаунт и режим «Только я».' }, { status: 403 });
  }
  if (!creator.privacy_level_options.includes(privacyLevel)) {
    return NextResponse.json({ error: 'Выбранная приватность недоступна этому аккаунту. Обновите настройки.' }, { status: 400 });
  }
  if (creator.max_video_post_duration_sec <= 0) {
    return NextResponse.json({ error: 'TikTok не вернул допустимую длительность публикации.' }, { status: 400 });
  }

  if (process.env.TIKTOK_CONTENT_POSTING_AUDITED !== 'true') {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: recentRowsRaw, error: capError } = await admin.from('tiktok_posts').select('user_id').gte('created_at', cutoff).limit(5000);
    if (capError) return NextResponse.json({ error: 'Не удалось проверить тестовый лимит TikTok.' }, { status: 500 });
    // The tiktok_posts migration can be ahead of generated Supabase Database types.
    const recentRows = (recentRowsRaw ?? []) as unknown as Array<{ user_id: string }>;
    const distinctUsers = new Set(recentRows.map((row) => row.user_id));
    if (!distinctUsers.has(user.id) && distinctUsers.size >= 5) {
      return NextResponse.json({ error: 'В тестовом режиме TikTok разрешено не более пяти разных аккаунтов-публикаторов за 24 часа.' }, { status: 429 });
    }
  }

  const { data: postData, error: insertError } = await admin.from('tiktok_posts').insert({
    user_id: user.id,
    beat_id: id,
    status: 'queued',
    caption,
    privacy_level: privacyLevel,
    disable_comment: body.disableComment === true || creator.comment_disabled,
    disable_duet: body.disableDuet === true || creator.duet_disabled,
    disable_stitch: body.disableStitch === true || creator.stitch_disabled,
    brand_content_toggle: body.brandContentToggle === true,
    brand_organic_toggle: body.brandOrganicToggle === true,
    video_path: beat.tt_video_path,
    tt_version: beat.tt_version,
    music_rights_confirmed: true,
    private_account_confirmed: body.privateAccountConfirmed === true,
    video_duration_sec: beat.tt_duration_sec,
  } as never).select('id,status,created_at').single();
  // Supabase generated types may not yet include tiktok_posts; narrow the migration-backed row shape here.
  const post = postData as unknown as { id: string; status: string; created_at: string } | null;

  if (insertError || !post) {
    const conflict = insertError?.code === '23505';
    return NextResponse.json({
      error: conflict ? 'Для этого релиза уже идёт публикация. Дождитесь результата.' : (insertError?.message ?? 'Не удалось создать публикацию.'),
    }, { status: conflict ? 409 : 500 });
  }

  await logEvent(user.id, id, 'tiktok_publish_started', 'Подтверждена публикация в TikTok.',
    { post_id: post.id, version: beat.tt_version, privacy: privacyLevel });
  after(async () => runTikTokPostJob(post.id, user.id));
  return NextResponse.json({ ok: true, post }, { status: 202 });
}
