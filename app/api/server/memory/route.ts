import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { isStorageAdmin } from '@/lib/free-tier';
import { getServerMemorySnapshot } from '@/lib/server-memory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  try {
    const [memory, isAdmin] = await Promise.all([
      getServerMemorySnapshot(),
      isStorageAdmin(user.id),
    ]);
    const gcAvailable = typeof (globalThis as typeof globalThis & { gc?: () => void }).gc === 'function';
    return NextResponse.json(
      { ...memory, isAdmin, gcAvailable },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
  } catch (error) {
    console.error('[server-memory]', (error as Error).message);
    return NextResponse.json({ error: 'Не удалось получить статистику RAM.' }, { status: 500 });
  }
}

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!(await isStorageAdmin(user.id))) {
    return NextResponse.json({ error: 'Освобождать память сервера может только администратор.' }, { status: 403 });
  }

  const gc = (globalThis as typeof globalThis & { gc?: () => void }).gc;
  if (typeof gc !== 'function') {
    return NextResponse.json(
      { error: 'Сборщик мусора недоступен. Проверьте запуск Node.js с параметром --expose-gc.' },
      { status: 503 },
    );
  }

  try {
    const before = await getServerMemorySnapshot();
    gc();
    await new Promise((resolve) => setTimeout(resolve, 150));
    const after = await getServerMemorySnapshot();

    return NextResponse.json({
      ok: true,
      before,
      after,
      heapFreedBytes: Math.max(0, before.node.heapUsedBytes - after.node.heapUsedBytes),
      containerFreedBytes: Math.max(0, (before.usedBytes ?? 0) - (after.usedBytes ?? 0)),
      note: 'Сборщик мусора освобождает только неиспользуемые объекты Node.js. Активные задачи FFmpeg не прерываются; память дочерних процессов освободится после завершения этих задач.',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('[server-memory-cleanup]', (error as Error).message);
    return NextResponse.json({ error: 'Не удалось выполнить сборку мусора.' }, { status: 500 });
  }
}
