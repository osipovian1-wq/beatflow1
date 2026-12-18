import { NextResponse } from 'next/server';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import type { Beat } from '@/lib/types';

export const runtime = 'nodejs';

/** Короткоживущая подписанная ссылка. Файлы лежат в приватных бакетах, публичных URL нет. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const kind = new URL(req.url).searchParams.get('kind');
  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Не найдено' }, { status: 404 });
  const b = data as unknown as Beat;
  const safe = b.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'beat';

  let bucket: string;
  let path: string | null;
  let name: string;
  if (kind === 'tiktok') { bucket = 'videos'; path = b.tt_video_path; name = `${safe} - TikTok.mp4`; }
  else if (kind === 'audio') { bucket = 'audio'; path = b.audio_path; name = b.audio_name; }
  else if (kind === 'cover') { bucket = 'covers'; path = b.cover_path; name = `${safe}.jpg`; }
  else return NextResponse.json({ error: 'Неизвестный тип файла' }, { status: 400 });

  if (!path) return NextResponse.json({ error: 'Файл ещё не создан' }, { status: 404 });
  const { data: signed, error } = await sb.storage.from(bucket).createSignedUrl(path, 300, { download: name });
  if (error || !signed) return NextResponse.json({ error: 'Не удалось создать ссылку' }, { status: 500 });
  return NextResponse.redirect(signed.signedUrl);
}
