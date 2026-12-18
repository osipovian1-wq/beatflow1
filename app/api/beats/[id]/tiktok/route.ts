import { NextResponse, after } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { claimTikTok, runTikTokJob } from '@/lib/jobs';
import { normalizeSettings } from '@/lib/tiktok-video';
import { maybeRunFreeTierCleanup } from '@/lib/free-tier';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Создать или пересоздать TikTok-видео с новыми настройками. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { settings?: unknown };
  const settings = normalizeSettings(body.settings);

  if (!(await claimTikTok(id, user.id, settings))) {
    return NextResponse.json({ error: 'Видео уже создаётся или бит не найден. Подождите окончания рендера.' }, { status: 409 });
  }
  after(async () => {
    await runTikTokJob(id, user.id);
    await maybeRunFreeTierCleanup('tiktok_render');
  });
  return NextResponse.json({ ok: true }, { status: 202 });
}
