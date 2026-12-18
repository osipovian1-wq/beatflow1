import { NextResponse, after } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { claimYouTube, runYouTubeJob } from '@/lib/jobs';
import { publishSchema } from '@/lib/validate';
import { getAccountInfo } from '@/lib/youtube';

export const runtime = 'nodejs';
export const maxDuration = 800;

/** Публикация через YouTube Data API v3. Повторный запуск защищён атомарным «захватом» статуса. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  const parsed = publishSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Неверные параметры' }, { status: 400 });

  if (!(await getAccountInfo(user.id))) {
    return NextResponse.json({ error: 'Сначала подключите YouTube-аккаунт в разделе «Настройки».' }, { status: 412 });
  }

  const { data: existing } = await supabaseAdmin().from('beats').select('yt_status,audio_path,audio_size').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!existing) return NextResponse.json({ error: 'Бит не найден' }, { status: 404 });
  const beatSource = existing as { yt_status: string; audio_path: string; audio_size: number };
  if (!beatSource.audio_path || beatSource.audio_size <= 0) {
    return NextResponse.json({ error: 'Исходный аудиофайл очищен по сроку хранения. Загрузите бит заново, чтобы опубликовать его.' }, { status: 410 });
  }
  const st = beatSource.yt_status;
  if (st === 'published' && !parsed.data.confirmRepublish) {
    return NextResponse.json(
      { error: 'Этот бит уже опубликован. Повторная публикация создаст второе видео — подтвердите её явно.', code: 'already_published' },
      { status: 409 },
    );
  }

  if (!(await claimYouTube(id, user.id, parsed.data.confirmRepublish))) {
    return NextResponse.json({ error: 'Публикация уже выполняется. Повторный запуск заблокирован.', code: 'in_progress' }, { status: 409 });
  }
  after(() => runYouTubeJob(id, user.id, parsed.data.privacy));
  return NextResponse.json({ ok: true }, { status: 202 });
}
