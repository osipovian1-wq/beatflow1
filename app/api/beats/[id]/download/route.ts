import { NextResponse, after } from 'next/server';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { logEvent } from '@/lib/history';
import { cleanupAfterDistribution } from '@/lib/free-tier';
import type { Beat } from '@/lib/types';

export const runtime = 'nodejs';

/**
 * TikTok MP4 is streamed through the app (not buffered in memory), so a
 * completed download can be recorded before the free-tier cleanup is checked.
 * Audio and cover keep their existing short-lived signed download URLs.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  const kind = new URL(req.url).searchParams.get('kind');
  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!data) return NextResponse.json({ error: 'Не найдено' }, { status: 404 });
  const beat = data as unknown as Beat;
  const safe = beat.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'beat';

  let bucket: string;
  let path: string | null;
  let name: string;
  if (kind === 'tiktok') {
    bucket = 'videos'; path = beat.tt_video_path; name = `${safe} - TikTok.mp4`;
  } else if (kind === 'audio') {
    bucket = 'audio'; path = beat.audio_path; name = beat.audio_name;
  } else if (kind === 'cover') {
    bucket = 'covers'; path = beat.cover_path; name = `${safe}.jpg`;
  } else {
    return NextResponse.json({ error: 'Неизвестный тип файла' }, { status: 400 });
  }

  if (!path) return NextResponse.json({ error: 'Файл уже очищен или ещё не создан' }, { status: 404 });
  const { data: signed, error } = await sb.storage.from(bucket).createSignedUrl(path, 300, { download: name });
  if (error || !signed?.signedUrl) {
    return NextResponse.json({ error: 'Не удалось создать ссылку' }, { status: 500 });
  }

  if (kind !== 'tiktok') return NextResponse.redirect(signed.signedUrl);

  const upstream = await fetch(signed.signedUrl, { cache: 'no-store' });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: 'Не удалось скачать TikTok-видео из хранилища' }, { status: 502 });
  }

  const reader = upstream.body.getReader();
  let downloadCompleted = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          downloadCompleted = true;
          controller.close();
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel(reason) {
      await reader.cancel(reason);
    },
  });

  after(async () => {
    if (!downloadCompleted) return;
    try {
      await logEvent(beat.user_id, beat.id, 'tiktok_downloaded', `TikTok-видео скачано: «${beat.title}»`, {
        version: beat.tt_version,
        bytes: Number(upstream.headers.get('content-length') ?? 0) || null,
      });
      await cleanupAfterDistribution(beat.id, beat.user_id, 'tiktok_downloaded');
    } catch (error) {
      console.error('[tiktok-download] post-response cleanup', (error as Error).message);
    }
  });

  const headers = new Headers({
    'Content-Type': upstream.headers.get('content-type') ?? 'video/mp4',
    'Content-Disposition': `attachment; filename="TikTok.mp4"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);
  return new Response(stream, { status: 200, headers });
}
