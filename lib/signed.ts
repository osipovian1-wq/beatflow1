import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';

/** Подписанные ссылки (1 час) для приватных файлов. Возвращает карту path → url. */
export async function signMany(bucket: 'audio' | 'covers' | 'videos', paths: Array<string | null | undefined>, ttl = 3600) {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const map: Record<string, string> = {};
  if (!list.length) return map;
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(bucket).createSignedUrls(list, ttl);
  data?.forEach((r) => {
    if (r.path && r.signedUrl) map[r.path] = r.signedUrl;
  });
  return map;
}
