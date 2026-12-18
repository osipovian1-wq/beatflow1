import Link from 'next/link';
import { Disc3, ExternalLink, Download } from 'lucide-react';
import { supabaseServer } from '@/lib/supabase/server';
import { signMany } from '@/lib/signed';
import { BeatsWatcher } from '@/components/BeatsWatcher';
import { Empty, PageTitle, TtBadge, YtBadge } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { TT_BUSY, YT_BUSY, type Beat } from '@/lib/types';

export default async function ReleasesPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from('beats').select('*').order('created_at', { ascending: false });
  const beats = (data ?? []) as unknown as Beat[];
  const covers = await signMany('covers', beats.map((b) => b.cover_path));
  const busy = beats.filter((b) => YT_BUSY.includes(b.yt_status) || TT_BUSY.includes(b.tt_status));

  return (
    <>
      <BeatsWatcher beats={busy.map((b) => ({ id: b.id, yt: b.yt_status, tt: b.tt_status }))} />
      <PageTitle title="Мои релизы" subtitle={`Всего битов: ${beats.length}`} action={<Link href="/upload" className="btn-primary">Загрузить бит</Link>} />
      {beats.length === 0 ? (
        <Empty icon={<Disc3 className="h-10 w-10" />} title="Релизов пока нет" hint="Загрузите первый бит — он появится здесь." />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {beats.map((b) => (
            <div key={b.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4">
              <Link href={`/releases/${b.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {covers[b.cover_path] && <img src={covers[b.cover_path]} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0">
                  <div className="truncate font-medium text-white">{b.title}</div>
                  <div className="text-xs text-zinc-500">{formatDate(b.created_at, true)}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5"><YtBadge status={b.yt_status} /><TtBadge status={b.tt_status} /></div>
                </div>
              </Link>
              <div className="flex flex-wrap gap-2 text-xs sm:justify-end">
                {b.yt_url && <a href={b.yt_url} target="_blank" rel="noopener noreferrer" className="btn-ghost px-3 py-1.5"><ExternalLink className="h-3.5 w-3.5" /> YouTube</a>}
                {b.tt_status === 'ready' && <a href={`/api/beats/${b.id}/download?kind=tiktok`} className="btn-ghost px-3 py-1.5"><Download className="h-3.5 w-3.5" /> TikTok</a>}
                <Link href={`/releases/${b.id}`} className="btn-ghost px-3 py-1.5">Открыть</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
