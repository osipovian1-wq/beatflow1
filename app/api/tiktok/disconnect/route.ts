import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { deleteTikTokAccountLocally, revokeTikTokAccount } from '@/lib/tiktok';
import { logEvent } from '@/lib/history';

export const runtime = 'nodejs';

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  let revokeWarning: string | null = null;
  try {
    await revokeTikTokAccount(user.id);
  } catch (error) {
    revokeWarning = (error as Error).message;
    await deleteTikTokAccountLocally(user.id);
  }
  await logEvent(user.id, null, 'tiktok_disconnected', 'TikTok-аккаунт отключён');
  return NextResponse.json({ ok: true, warning: revokeWarning });
}
