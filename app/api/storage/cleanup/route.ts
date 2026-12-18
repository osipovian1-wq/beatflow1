import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { isStorageAdmin, runFreeTierCleanupNow } from '@/lib/free-tier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!(await isStorageAdmin(user.id))) {
    return NextResponse.json({ error: 'Запуск общей очистки доступен только администратору.' }, { status: 403 });
  }

  try {
    const result = await runFreeTierCleanupNow('manual_storage_page');
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error('[storage-cleanup]', (error as Error).message);
    return NextResponse.json({ error: 'Автоочистка не завершилась: ' + (error as Error).message }, { status: 500 });
  }
}
