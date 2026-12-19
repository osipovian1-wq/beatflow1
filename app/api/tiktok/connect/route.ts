import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { currentUser } from '@/lib/supabase/server';
import { buildTikTokAuthUrl } from '@/lib/tiktok';
import { getSiteUrl } from '@/lib/site-url';

export const runtime = 'nodejs';

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_CLIENT_SECRET) {
    return NextResponse.redirect(new URL('/settings?tt=not_configured', getSiteUrl()));
  }

  const state = randomBytes(32).toString('base64url');
  const response = NextResponse.redirect(buildTikTokAuthUrl(state));
  response.cookies.set('tt_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 600,
    path: '/',
  });
  return response;
}
