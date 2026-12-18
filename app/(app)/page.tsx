import Link from 'next/link';
import { Plus, Disc3, Youtube, Film, SlidersHorizontal, Clock, ArrowUpRight, Music2 } from 'lucide-react';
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
        title="Твоя студия BeatFlow"
        subtitle="Загружай биты, оформляй релизы и следи за публикациями."
      />

      <section className="card relative mb-8 overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-1/4 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="relative z-10 max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-zinc-400">
            <Music2 className="h-3.5 w-3.5 text-accent-soft" /> Your music workspace
          </div>
          <h2 className="text-2xl font-semibold leading-tight text-white sm:text-4xl">
            От первого бита до готового релиза.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
            Всё необходимое для твоей музыки — загрузка, обложки, пресеты, YouTube и TikTok — в одном простом интерфейсе.
          </p>
          <Link href="/upload" className="btn-primary mt-6">
            <Plus className="h-4 w-4" /> Загрузить новый бит <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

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
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {beats.map((b, i) => <BeatCard key={b.id} beat={b} coverUrl={covers[b.cover_path]} index={i} />)}
          </div>
        )}
      </section>

      <div className="mt-10 grid min-w-0 gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Готовые TikTok-видео</h2>
          </div>
          {ready.length === 0 ? (
            <div className="card p-6 text-sm text-zinc-400">Видео появятся здесь после рендера — он запускается автоматически при загрузке бита.</div>
          ) : (
            <div className="card w-full min-w-0 divide-y divide-line overflow-hidden">
              {ready.map((b) => (
                <div key={b.id} className="flex min-w-0 items-center gap-3 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {covers[b.cover_path] && <img src={covers[b.cover_path]} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                  <div className="min-w-0 flex-1">
                    <Link href={`/releases/${b.id}`} className="block truncate text-sm font-medium text-white hover:text-accent-soft">{b.title}</Link>
                    <div className="text-xs text-zinc-500">{formatDate(b.tt_created_at, true)}</div>
                  </div>
                  <a href={`/api/beats/${b.id}/download?kind=tiktok`} className="btn-ghost shrink-0 whitespace-nowrap px-3 py-1.5 text-xs">Скачать</a>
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
            <div className="card w-full min-w-0 divide-y divide-line overflow-hidden">
              {presets.map((p) => (
                <div key={p.id} className="flex min-w-0 items-center gap-3 p-3">
                  {p.cover_path && covers[p.cover_path]
                    ? <img src={covers[p.cover_path]} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    : <div className="grid h-12 w-12 place-items-center rounded-lg bg-surface2"><Disc3 className="h-5 w-5 text-zinc-500" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{p.name}</div>
                    <div className="text-xs text-zinc-500">{p.genre || 'Без жанра'} · {formatDate(p.updated_at, true)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-10">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-zinc-500" />
          <h2 className="text-lg font-semibold text-white">Последние действия</h2>
        </div>
        {history.length === 0 ? (
          <div className="card p-6 text-sm text-zinc-400">История появится после первых действий с битами.</div>
        ) : (
          <div className="card w-full min-w-0 divide-y divide-line overflow-hidden">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm text-zinc-200">{h.message}</div>
                  <div className="text-xs text-zinc-500">{h.event.replaceAll('_', ' ')}</div>
                </div>
                <div className="shrink-0 text-xs text-zinc-500">{formatDate(h.created_at, true)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
