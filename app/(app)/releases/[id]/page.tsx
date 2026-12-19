import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock, Download } from 'lucide-react';
import { supabaseServer, currentUser } from '@/lib/supabase/server';
import { signMany } from '@/lib/signed';
import { getAccountInfo } from '@/lib/youtube';
import { getTikTokAccountInfo, getLatestTikTokPost } from '@/lib/tiktok';
import { BeatsWatcher } from '@/components/BeatsWatcher';
import { ReleaseEditor } from '@/components/ReleaseEditor';
import { TikTokPanel } from '@/components/TikTokPanel';
import { TikTokPublisher } from '@/components/TikTokPublisher';
import { YouTubePanel } from '@/components/YouTubePanel';
import { Alert } from '@/components/ui';
import { formatBytes, formatDate, formatDuration } from '@/lib/format';
import { TT_BUSY, YT_BUSY, type Beat, type HistoryItem } from '@/lib/types';

export default async function ReleasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; tt?: string }> }) {
  const { id } = await params;
  const { new: isNew, tt } = await searchParams;
  const user = (await currentUser())!;
  const sb = await supabaseServer();

  const { data } = await sb.from('beats').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const beat = data as unknown as Beat;

  const [{ data: hist }, covers, audios, videos, account, tiktokAccount, latestTikTokPost] = await Promise.all([
    sb.from('history').select('*').eq('beat_id', id).order('created_at', { ascending: false }),
    signMany('covers', [beat.cover_path]),
    signMany('audio', [beat.audio_path]),
    signMany('videos', [beat.tt_video_path]),
    getAccountInfo(user.id),
    getTikTokAccountInfo(user.id),
    getLatestTikTokPost(user.id, id),
  ]);
  const history = (hist ?? []) as unknown as HistoryItem[];
  const busy = YT_BUSY.includes(beat.yt_status) || TT_BUSY.includes(beat.tt_status);

  return (
    <>
      {busy && <BeatsWatcher beats={[{ id: beat.id, yt: beat.yt_status, tt: beat.tt_status }]} />}
      <Link href="/releases" className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Все релизы</Link>

      {isNew && <div className="mb-4"><Alert tone="green">{tt === '0' ? 'Бит сохранён без TikTok-видео. Если захотите, откройте блок TikTok ниже и запустите рендер вручную.' : 'Бит сохранён. TikTok-видео создаётся автоматически — страница обновится, когда оно будет готово.'}</Alert></div>}
      {(!beat.audio_path || beat.audio_size <= 0) && <div className="mb-4"><Alert tone="amber">{beat.tt_error?.includes('после скачивания') ? 'Исходный бит и TikTok-видео автоматически очищены после скачивания TikTok-видео и публикации на YouTube. Карточка релиза, обложка и ссылка на YouTube сохранены.' : 'Исходный аудиофайл автоматически удалён после срока хранения (180 дней). Карточка релиза и обложка сохранены, но исходник больше нельзя скачать, а TikTok-видео или YouTube-материалы — подготовить повторно.'}</Alert></div>}

      <div className="card mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {covers[beat.cover_path] && <img src={covers[beat.cover_path]} alt={beat.title} className="h-40 w-40 shrink-0 rounded-2xl object-cover" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold text-white">{beat.title}</h1>
              <div className="mt-1 text-sm text-zinc-400">
                {[beat.bpm && `${beat.bpm} BPM`, beat.musical_key, beat.genre].filter(Boolean).join(' · ')}
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                Создан {formatDate(beat.created_at, true)} · {formatDuration(beat.audio_duration)} · {beat.audio_path ? formatBytes(beat.audio_size) : 'исходный аудиофайл очищен'} · {beat.audio_name}
              </div>
            </div>
            <ReleaseEditor beat={beat} />
          </div>
          <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-zinc-300">{beat.description}</p>
          {beat.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {beat.tags.map((t) => <span key={t} className="rounded-md bg-accent/15 px-2 py-0.5 text-xs text-accent-soft">{t}</span>)}
            </div>
          )}
          {beat.audio_path && audios[beat.audio_path] && <audio className="mt-4 h-10 w-full" controls preload="none" src={audios[beat.audio_path]} />}
        </div>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <YouTubePanel beat={beat} connected={!!account} channelTitle={account?.channel_title ?? null} />
        <TikTokPanel beat={beat} videoUrl={videos[beat.tt_video_path ?? ''] ?? null} />
      </div>
      <div className="mt-6">
        <TikTokPublisher
          beatId={beat.id}
          beatTitle={beat.title}
          beatDescription={beat.description}
          videoUrl={videos[beat.tt_video_path ?? ''] ?? null}
          connected={!!tiktokAccount}
          initialPost={latestTikTokPost}
        />
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-white">История действий</h2>
        {history.length === 0 ? (
          <div className="card p-5 text-sm text-zinc-400">Событий пока нет.</div>
        ) : (
          <ol className="card divide-y divide-line">
            {history.map((h) => (
              <li key={h.id} className="flex items-start gap-3 p-3 text-sm">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                <div className="min-w-0 flex-1 text-zinc-200">{h.message}</div>
                <div className="shrink-0 text-xs text-zinc-500">{formatDate(h.created_at, true)}</div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2 text-xs text-zinc-400">
        {beat.audio_path && <a className="btn-ghost px-3 py-1.5" href={`/api/beats/${beat.id}/download?kind=audio`}><Download className="h-3.5 w-3.5" /> Исходный аудиофайл</a>}
        <a className="btn-ghost px-3 py-1.5" href={`/api/beats/${beat.id}/download?kind=cover`}><Download className="h-3.5 w-3.5" /> Обложка (JPEG)</a>
      </div>
    </>
  );
}
