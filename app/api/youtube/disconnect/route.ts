import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { disconnectAccount } from '@/lib/youtube';
import { logEvent } from '@/lib/history';

export const runtime = 'nodejs';

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  await disconnectAccount(user.id);
  await logEvent(user.id, null, 'youtube_disconnected', 'YouTube-аккаунт отключён');
  return NextResponse.json({ ok: true });
}
