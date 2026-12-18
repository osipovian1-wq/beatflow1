import { NextResponse, after } from 'next/server';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { freeTierConfig, isAutoCleanupEnabled, isStorageAdmin, maybeRunFreeTierCleanup, setAutoCleanupEnabled } from '@/lib/free-tier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STORAGE_QUOTA_BYTES = 1_000_000_000;
const PAGE_SIZE = 1000;

type FileEntry = {
  name: string;
  id: string | null;
  metadata?: { size?: number | string | null } | null;
};

async function scanBucket(bucket: string) {
  const admin = supabaseAdmin();
  const totals = { name: bucket, bytes: 0, objects: 0 };

  async function scanFolder(prefix: string, depth: number): Promise<void> {
    if (depth > 8) throw new Error('Слишком глубокая структура папок в Storage.');
    let offset = 0;

    while (true) {
      const { data, error } = await admin.storage.from(bucket).list(prefix, {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw new Error('Не удалось прочитать бакет ' + bucket + ': ' + error.message);

      const entries = (data ?? []) as FileEntry[];
      for (const entry of entries) {
        if (entry.id === null) {
          const child = prefix ? prefix + '/' + entry.name : entry.name;
          await scanFolder(child, depth + 1);
          continue;
        }
        totals.objects += 1;
        const size = Number(entry.metadata?.size ?? 0);
        if (Number.isFinite(size) && size > 0) totals.bytes += size;
      }

      if (entries.length < PAGE_SIZE) break;
      offset += entries.length;
    }
  }

  await scanFolder('', 0);
  return totals;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  try {
    const admin = supabaseAdmin();
    const { data: buckets, error } = await admin.storage.listBuckets();
    if (error) throw new Error(error.message);

    const usage = await Promise.all((buckets ?? []).map((bucket) => scanBucket(bucket.name)));
    const usedBytes = usage.reduce((sum, bucket) => sum + bucket.bytes, 0);
    const objectCount = usage.reduce((sum, bucket) => sum + bucket.objects, 0);
    const cfg = freeTierConfig();
    const [autoCleanupEnabled, isAdmin] = await Promise.all([
      isAutoCleanupEnabled(),
      isStorageAdmin(user.id),
    ]);

    after(() => maybeRunFreeTierCleanup('storage_usage'));

    return NextResponse.json({
      plan: 'Free',
      quotaBytes: STORAGE_QUOTA_BYTES,
      usedBytes,
      freeBytes: Math.max(0, STORAGE_QUOTA_BYTES - usedBytes),
      percent: (usedBytes / STORAGE_QUOTA_BYTES) * 100,
      objectCount,
      buckets: usage,
      autoCleanupEnabled,
      isAdmin,
      retention: {
        tiktokRetentionDays: cfg.tiktokRetentionDays,
        beatAudioRetentionDays: cfg.beatAudioRetentionDays,
        historyRetentionDays: cfg.historyRetentionDays,
        cleanupIntervalMinutes: cfg.cleanupIntervalMinutes,
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[storage-usage]', (error as Error).message);
    return NextResponse.json({ error: 'Не удалось получить данные хранилища. ' + (error as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!(await isStorageAdmin(user.id))) {
    return NextResponse.json({ error: 'Изменять глобальные настройки может только администратор.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null) as { autoCleanupEnabled?: unknown } | null;
  if (!body || typeof body.autoCleanupEnabled !== 'boolean') {
    return NextResponse.json({ error: 'Ожидается значение autoCleanupEnabled: true или false.' }, { status: 400 });
  }

  try {
    const { setAutoCleanupEnabled } = await import('@/lib/free-tier');
    await setAutoCleanupEnabled(body.autoCleanupEnabled);
    return NextResponse.json({ ok: true, autoCleanupEnabled: body.autoCleanupEnabled });
  } catch (error) {
    return NextResponse.json({ error: 'Не удалось сохранить настройку: ' + (error as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
  if (!(await isStorageAdmin(user.id))) {
    return NextResponse.json({ error: 'Изменять глобальные настройки может только администратор.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null) as { autoCleanupEnabled?: unknown } | null;
  if (!body || typeof body.autoCleanupEnabled !== 'boolean') {
    return NextResponse.json({ error: 'Ожидается значение autoCleanupEnabled: true или false.' }, { status: 400 });
  }

  try {
    await setAutoCleanupEnabled(body.autoCleanupEnabled);
    return NextResponse.json({ ok: true, autoCleanupEnabled: body.autoCleanupEnabled });
  } catch (error) {
    return NextResponse.json({ error: 'Не удалось сохранить настройку: ' + (error as Error).message }, { status: 500 });
  }
}
