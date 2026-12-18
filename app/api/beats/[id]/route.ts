import { NextResponse, after } from 'next/server';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { refreshYouTube, recoverStaleJobs } from '@/lib/jobs';
import { beatMetaSchema } from '@/lib/validate';
import { logEvent } from '@/lib/history';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { Beat } from '@/lib/types';
import { maybeRunFreeTierCleanup } from '@/lib/free-tier';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

/** Статус бита для опроса с клиента. Заодно дообновляет статус «Обработка» у YouTube. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Не найдено' }, { status: 404 });
  let beat = data as unknown as Beat;
  if (await recoverStaleJobs(beat)) {
    const { data: refreshed } = await sb.from('beats').select('*').eq('id', id).maybeSingle();
    if (refreshed) beat = refreshed as unknown as Beat;
  }
  after(() => maybeRunFreeTierCleanup('beat_status'));
  if (beat.yt_status === 'processing') after(() => refreshYouTube(beat));
  return NextResponse.json({
    yt_status: beat.yt_status, yt_url: beat.yt_url, yt_error: beat.yt_error,
    tt_status: beat.tt_status, tt_error: beat.tt_error, tt_version: beat.tt_version,
  });
}

/** Редактирование данных бита (название, описание и т.д.). */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const parsed = beatMetaSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Неверные данные' }, { status: 400 });
  const d = parsed.data;
  const sb = await supabaseServer();
  const { error, data } = await sb
    .from('beats')
    .update({
      title: d.title, description: d.description, bpm: d.bpm ?? null, musical_key: d.musical_key || null,
      genre: d.genre || null, tags: d.tags,
      social_links: Object.fromEntries(Object.entries(d.social_links).filter(([, v]) => v)),
      contact_info: d.contact_info,
    })
    .eq('id', id)
    .select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: 'Не найдено' }, { status: 404 });
  await logEvent(user.id, id, 'beat_edited', 'Данные бита изменены');
  return NextResponse.json({ ok: true });
}

/** Удаление бита вместе с файлами. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Не найдено' }, { status: 404 });
  const b = data as unknown as Beat;
  if (['preparing', 'uploading'].includes(b.yt_status) || ['pending', 'rendering'].includes(b.tt_status)) {
    return NextResponse.json({ error: 'Нельзя удалить бит, пока идёт обработка или публикация' }, { status: 409 });
  }
  const admin = supabaseAdmin();
  if (b.audio_path) await admin.storage.from('audio').remove([b.audio_path]);
  await admin.storage.from('covers').remove([b.cover_path]);
  if (b.tt_video_path) await admin.storage.from('videos').remove([b.tt_video_path]);
  await admin.from('beats').delete().eq('id', id).eq('user_id', user.id);
  return NextResponse.json({ ok: true });
}
