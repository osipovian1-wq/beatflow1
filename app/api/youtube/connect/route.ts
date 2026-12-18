import { getSiteUrl } from '@/lib/site-url';
import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { currentUser } from '@/lib/supabase/server';
import { buildAuthUrl } from '@/lib/youtube';

export const runtime = 'nodejs';

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.redirect(new URL('/settings?yt=not_configured', getSiteUrl()));
  }
  // state = защита от CSRF; хранится в httpOnly-куке и сверяется в callback.
  const state = randomBytes(24).toString('base64url');
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set('yt_oauth_state', state, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 600, path: '/',
  });
  return res;
}
