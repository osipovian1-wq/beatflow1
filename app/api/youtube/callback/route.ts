import { getSiteUrl } from '@/lib/site-url';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { currentUser } from '@/lib/supabase/server';
import { saveAccountFromCode } from '@/lib/youtube';
import { logEvent } from '@/lib/history';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const site = getSiteUrl();
  const back = (q: string) => NextResponse.redirect(new URL(`/settings?${q}`, site));
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL('/login', site));

  const url = new URL(req.url);
  const store = await cookies();
  const expected = store.get('yt_oauth_state')?.value;
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');

  if (url.searchParams.get('error')) return back('yt=denied');
  if (!expected || !state || expected !== state || !code) return back('yt=bad_state');

  try {
    const { channelTitle } = await saveAccountFromCode(user.id, code);
    await logEvent(user.id, null, 'youtube_connected', `Подключён YouTube-канал «${channelTitle}»`);
    const res = back('yt=connected');
    res.cookies.delete('yt_oauth_state');
    return res;
  } catch (e) {
    console.error('[youtube oauth]', (e as Error).message);
    return back(`yt=error&msg=${encodeURIComponent((e as Error).message.slice(0, 200))}`);
  }
}
