import Link from 'next/link';
import { Clock } from 'lucide-react';
import { supabaseServer } from '@/lib/supabase/server';
import { Empty, PageTitle } from '@/components/ui';
import { formatDate } from '@/lib/format';
import type { HistoryItem } from '@/lib/types';

const DOT: Record<string, string> = {
  youtube_error: 'bg-red-400', tiktok_error: 'bg-red-400',
  youtube_published: 'bg-emerald-400', tiktok_ready: 'bg-emerald-400',
};

export default async function HistoryPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from('history').select('*').order('created_at', { ascending: false }).limit(200);
  const items = (data ?? []) as unknown as HistoryItem[];
  const ids = [...new Set(items.map((i) => i.beat_id).filter(Boolean))] as string[];
  const titles: Record<string, string> = {};
  if (ids.length) {
    const { data: beats } = await sb.from('beats').select('id,title').in('id', ids);
    (beats as Array<{ id: string; title: string }> | null)?.forEach((b) => (titles[b.id] = b.title));
  }

  return (
    <>
      <PageTitle title="История действий" subtitle="Загрузки, оформление, публикации и рендеры — последние 200 событий" />
      {items.length === 0 ? (
        <Empty icon={<Clock className="h-10 w-10" />} title="История пуста" hint="События появятся после загрузки первого бита." />
      ) : (
        <ol className="card divide-y divide-line">
          {items.map((h) => (
            <li key={h.id} className="flex items-start gap-3 p-3.5 text-sm">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[h.event] ?? 'bg-accent-soft'}`} />
              <div className="min-w-0 flex-1">
                <div className="text-zinc-100">{h.message}</div>
                {h.beat_id && titles[h.beat_id] && (
                  <Link href={`/releases/${h.beat_id}`} className="text-xs text-accent-soft hover:text-white">{titles[h.beat_id]}</Link>
                )}
              </div>
              <div className="shrink-0 text-xs text-zinc-500">{formatDate(h.created_at, true)}</div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
