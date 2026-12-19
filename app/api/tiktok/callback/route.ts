import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { currentUser } from '@/lib/supabase/server';
import { exchangeTikTokCode } from '@/lib/tiktok';
import { logEvent } from '@/lib/history';
import { getSiteUrl } from '@/lib/site-url';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const site = getSiteUrl();
  const back = (query: string) => NextResponse.redirect(new URL('/settings?' + query, site));
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL('/login', site));

  const url = new URL(req.url);
  const store = await cookies();
  const expected = store.get('tt_oauth_state')?.value;
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');

  if (url.searchParams.get('error')) return back('tt=denied');
  if (!expected || !state || expected !== state || !code) return back('tt=bad_state');

  try {
    const account = await exchangeTikTokCode(user.id, code);
    await logEvent(user.id, null, 'tiktok_connected', 'Подключён TikTok-аккаунт «' + account.displayName + '»');
    const response = back('tt=connected');
    response.cookies.delete('tt_oauth_state');
    return response;
  } catch (error) {
    console.error('[tiktok oauth]', (error as Error).message);
    return back('tt=error&msg=' + encodeURIComponent((error as Error).message.slice(0, 180)));
  }
}
