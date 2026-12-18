import Link from 'next/link';
import { Plus, Disc3, Youtube, Film, SlidersHorizontal, Clock } from 'lucide-react';
import { supabaseServer } from '@/lib/supabase/server';
import { signMany } from '@/lib/signed';
import { BeatCard } from '@/components/BeatCard';
import { BeatsWatcher } from '@/components/BeatsWatcher';
import { Empty, FadeIn, PageTitle } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { YT_BUSY, TT_BUSY, type Beat, type HistoryItem, type Preset } from '@/lib/types';

export default async function Dashboard() {
  const sb = await supabaseServer();
  const [beatsRes, presetsRes, histRes, uploaded, published, videos, readyCount] = await Promise.all([
    sb.from('beats').select('*').order('created_at', { ascending: false }).limit(8),
    sb.from('presets').select('*').order('updated_at', { ascending: false }).limit(6),
    sb.from('history').select('*').order('created_at', { ascending: false }).limit(8),
    sb.from('beats').select('id', { count: 'exact', head: true }),
    sb.from('beats').select('id', { count: 'exact', head: true }).eq('yt_status', 'published'),
    sb.from('beats').select('*').eq('tt_status', 'ready').order('tt_created_at', { ascending: false }).limit(4),
    sb.from('beats').select('id', { count: 'exact', head: true }).eq('tt_status', 'ready'),
  ]);

  const beats = (beatsRes.data ?? []) as unknown as Beat[];
  const presets = (presetsRes.data ?? []) as unknown as Preset[];
  const history = (histRes.data ?? []) as unknown as HistoryItem[];
  const ready = (videos.data ?? []) as unknown as Beat[];
  const covers = await signMany('covers', [...beats.map((b) => b.cover_path), ...ready.map((b) => b.cover_path), ...presets.map((p) => p.cover_path)]);
  const busy = beats.filter((b) => YT_BUSY.includes(b.yt_status) || TT_BUSY.includes(b.tt_status));

  const stats = [
    { label: 'Загружено битов', value: uploaded.count ?? 0, icon: Disc3 },
    { label: 'Опубликовано на YouTube', value: published.count ?? 0, icon: Youtube },
    { label: 'Готовых TikTok-видео', value: readyCount.count ?? 0, icon: Film },
    { label: 'Пресетов', value: presets.length, icon: SlidersHorizontal },
  ];

  return (
    <>
      <BeatsWatcher beats={busy.map((b) => ({ id: b.id, yt: b.yt_status, tt: b.tt_status }))} />
      <PageTitle
        title="Панель управления"
        subtitle="Весь выпуск бита — от файла до TikTok-видео — в одном месте"
        action={<Link href="/upload" className="btn-primary"><Plus className="h-4 w-4" /> Загрузить новый бит</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <FadeIn key={s.label} delay={i * 0.05}>
            <div className="card p-4">
              <s.icon className="mb-3 h-5 w-5 text-accent-soft" />
              <div className="text-2xl font-semibold text-white">{s.value}</div>
              <div className="text-xs text-zinc-400">{s.label}</div>
            </div>
          </FadeIn>
        ))}
      </div>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Последние публикации</h2>
          <Link href="/releases" className="text-sm text-accent-soft hover:text-white">Все релизы →</Link>
        </div>
        {beats.length === 0 ? (
          <Empty icon={<Disc3 className="h-10 w-10" />} title="Пока нет ни одного бита"
            hint="Загрузите первый бит — название, обложку и описание можно подставить из пресета."
            action={<Link href="/upload" className="btn-primary">Загрузить бит</Link>} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {beats.map((b, i) => <BeatCard key={b.id} beat={b} coverUrl={covers[b.cover_path]} index={i} />)}
          </div>
        )}
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Готовые TikTok-видео</h2>
          </div>
          {ready.length === 0 ? (
            <div className="card p-6 text-sm text-zinc-400">Видео появятся здесь после рендера — он запускается автоматически при загрузке бита.</div>
          ) : (
            <div className="card divide-y divide-line">
              {ready.map((b) => (
                <div key={b.id} className="flex items-center gap-3 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {covers[b.cover_path] && <img src={covers[b.cover_path]} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                  <div className="min-w-0 flex-1">
                    <Link href={`/releases/${b.id}`} className="block truncate text-sm font-medium text-white hover:text-accent-soft">{b.title}</Link>
                    <div className="text-xs text-zinc-500">{formatDate(b.tt_created_at, true)}</div>
                  </div>
                  <a href={`/api/beats/${b.id}/download?kind=tiktok`} className="btn-ghost px-3 py-1.5 text-xs">Скачать</a>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Сохранённые пресеты</h2>
            <Link href="/presets" className="text-sm text-accent-soft hover:text-white">Управлять →</Link>
          </div>
          {presets.length === 0 ? (
            <div className="card p-6 text-sm text-zinc-400">Пресетов пока нет. Сохраните оформление при загрузке бита или создайте пресет в разделе «Пресеты».</div>
          ) : (
            <div className="card divide-y divide-line">
              {presets.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-3">
                  {p.cover_path && covers[p.cover_path]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={covers[p.cover_path]} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    : <div className="grid h-12 w-12 place-items-center rounded-lg bg-surface2 text-zinc-600"><SlidersHorizontal className="h-5 w-5" /></div>}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-white">{p.name}</div>
                    <div className="truncate text-xs text-zinc-500">{p.tags.slice(0, 4).join(', ') || 'без тегов'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 text-lg font-semibold text-white">Последние действия</h2>
        {history.length === 0 ? (
          <div className="card p-6 text-sm text-zinc-400">История пуста.</div>
        ) : (
          <div className="card divide-y divide-line">
            {history.map((h) => (
              <div key={h.id} className="flex items-start gap-3 p-3 text-sm">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                <div className="min-w-0 flex-1 text-zinc-200">{h.message}</div>
                <div className="shrink-0 text-xs text-zinc-500">{formatDate(h.created_at, true)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
