import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { getTikTokCreatorInfo } from '@/lib/tiktok';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  try {
    const creator = await getTikTokCreatorInfo(user.id);
    return NextResponse.json({
      ...creator,
      audited: process.env.TIKTOK_CONTENT_POSTING_AUDITED === 'true',
      accountIsPrivate: !creator.privacy_level_options.includes('PUBLIC_TO_EVERYONE'),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
