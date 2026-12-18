import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { logEvent } from '@/lib/history';
import { cleanupAfterDistribution } from '@/lib/free-tier';
import { composeDescription, youtubeTags } from '@/lib/beat-text';
import type { Beat } from '@/lib/types';

export const runtime = 'nodejs';

/**
 * TuneToTube не имеет публичного API и не разрешает автоматизацию, поэтому здесь только честный «ручной» сценарий:
 *  - prepare: готовим материалы (название, описание, теги, ссылки на аудио и обложку) и переводим бит в «Ожидает публикации»;
 *  - complete: пользователь сам публикует на tunestotube.com и вставляет ссылку на готовое видео.
 */
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('prepare') }),
  z.object({ action: z.literal('complete'), url: z.string().trim().max(300) }),
]);

function parseYouTubeId(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'music.youtube.com') {
      id = u.searchParams.get('v') ?? (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null);
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Неверные параметры' }, { status: 400 });

  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Бит не найден' }, { status: 404 });
  const beat = data as unknown as Beat;
  const admin = supabaseAdmin();

  if (['preparing', 'uploading', 'processing'].includes(beat.yt_status)) {
    return NextResponse.json({ error: 'Публикация через YouTube API уже выполняется.' }, { status: 409 });
  }

  if (parsed.data.action === 'prepare') {
    if (!beat.audio_path || beat.audio_size <= 0) {
      return NextResponse.json({ error: 'Исходный аудиофайл очищен по сроку хранения. Загрузите бит заново, чтобы подготовить материалы.' }, { status: 410 });
    }
    if (beat.yt_status === 'published') {
      return NextResponse.json({ error: 'Бит уже опубликован на YouTube.' }, { status: 409 });
    }
    if (beat.yt_status !== 'pending' || beat.yt_method !== 'tunetotube_manual') {
      await admin.from('beats').update({ yt_method: 'tunetotube_manual', yt_status: 'pending', yt_error: null, yt_started_at: new Date().toISOString() } as never)
        .eq('id', id).eq('user_id', user.id);
      await logEvent(user.id, id, 'youtube_manual_prepared', 'Материалы для TuneToTube подготовлены, ожидается ручная публикация');
    }
    const [audio, cover] = await Promise.all([
      sb.storage.from('audio').createSignedUrl(beat.audio_path, 3600, { download: beat.audio_name }),
      sb.storage.from('covers').createSignedUrl(beat.cover_path, 3600, { download: `${beat.title}.jpg` }),
    ]);
    return NextResponse.json({
      site: 'https://www.tunestotube.com/',
      title: beat.title,
      description: composeDescription(beat),
      tags: youtubeTags(beat.tags).join(', '),
      audioUrl: audio.data?.signedUrl ?? null,
      coverUrl: cover.data?.signedUrl ?? null,
      audioIsMp3: /\.mp3$/i.test(beat.audio_name),
    });
  }

  const videoId = parseYouTubeId(parsed.data.url);
  if (!videoId) return NextResponse.json({ error: 'Не похоже на ссылку на видео YouTube.' }, { status: 400 });
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  await admin.from('beats').update({
    yt_method: 'tunetotube_manual', yt_status: 'published', yt_video_id: videoId, yt_url: url,
    yt_error: null, yt_finished_at: new Date().toISOString(),
  } as never).eq('id', id).eq('user_id', user.id);
  await logEvent(user.id, id, 'youtube_published', 'Публикация через TuneToTube подтверждена пользователем (ссылка добавлена вручную)', { url, videoId });
  after(() => cleanupAfterDistribution(id, user.id, 'tunetotube_manual_published'));
  return NextResponse.json({ ok: true, url });
}
