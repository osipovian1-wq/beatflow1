'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Download, ExternalLink, Loader2, RefreshCw, Youtube } from 'lucide-react';
import { Alert, Modal, YtBadge } from '@/components/ui';
import { YT_BUSY, type Beat, type Privacy } from '@/lib/types';

interface Kit {
  site: string; title: string; description: string; tags: string;
  audioUrl: string | null; coverUrl: string | null; audioIsMp3: boolean;
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn-ghost px-2.5 py-1.5 text-xs"
      onClick={async () => { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}>
      {ok ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} {label}
    </button>
  );
}

export function YouTubePanel({ beat, connected, channelTitle }: { beat: Beat; connected: boolean; channelTitle: string | null }) {
  const router = useRouter();
  const [privacy, setPrivacy] = useState<Privacy>('public');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [kit, setKit] = useState<Kit | null>(null);
  const [link, setLink] = useState('');

  const running = YT_BUSY.includes(beat.yt_status);
  const published = beat.yt_status === 'published';
  const manualWaiting = beat.yt_status === 'pending' && beat.yt_method === 'tunetotube_manual';

  async function publish(confirmRepublish = false) {
    if (busy) return; // защита от двойного клика
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/beats/${beat.id}/youtube`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ privacy, confirmRepublish }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Ошибка ${r.status}`);
      setConfirm(false);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function tunetotube(body: object) {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/beats/${beat.id}/tunetotube`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Ошибка ${r.status}`);
      if ('site' in j) setKit(j as Kit);
      else { setKit(null); setLink(''); }
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card min-w-0 max-w-full p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Youtube className="h-5 w-5 text-red-400" /> Публикация на YouTube</h2>
        <YtBadge status={beat.yt_status} />
      </div>

      {running && (
        <Alert tone="blue">
          <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />
            {beat.yt_status === 'preparing' && 'Собираем видео из аудио и обложки…'}
            {beat.yt_status === 'uploading' && 'Загружаем видео на YouTube…'}
            {beat.yt_status === 'processing' && 'YouTube обрабатывает видео. Это может занять несколько минут.'}
          </div>
          {beat.yt_url && <a className="mt-2 inline-flex items-center gap-1 underline" href={beat.yt_url} target="_blank" rel="noopener noreferrer">Открыть видео <ExternalLink className="h-3.5 w-3.5" /></a>}
        </Alert>
      )}

      {published && beat.yt_url && (
        <Alert tone="green">
          Опубликовано{beat.yt_method === 'tunetotube_manual' ? ' через TuneToTube (ссылка добавлена вручную)' : ' через YouTube API'}.{' '}
          <a className="inline-flex items-center gap-1 underline" href={beat.yt_url} target="_blank" rel="noopener noreferrer">{beat.yt_url} <ExternalLink className="h-3.5 w-3.5" /></a>
        </Alert>
      )}

      {beat.yt_status === 'error' && (
        <Alert>
          <div className="font-medium">Не удалось опубликовать</div>
          <div className="mt-1">{beat.yt_error ?? 'Неизвестная ошибка.'}</div>
        </Alert>
      )}

      {(!beat.audio_path || beat.audio_size <= 0) && <div className="mt-3"><Alert tone="amber">{beat.tt_error?.includes('после скачивания') ? 'Исходный бит автоматически удалён после скачивания TikTok-видео и публикации на YouTube. Карточка, обложка и ссылка на YouTube сохранены.' : 'Исходный аудиофайл автоматически удалён после 180 дней. Карточка и обложка сохранены, но повторно подготовить материалы или опубликовать этот бит уже нельзя.'}</Alert></div>}
      {error && <div className="mt-3"><Alert>{error}</Alert></div>}

      {!running && (
        <div className="mt-4 space-y-5">
          {/* Основной способ — YouTube Data API */}
          <div>
            <div className="mb-1 text-sm font-medium text-white">Через YouTube API (автоматически)</div>
            {connected ? (
              <>
                <p className="mb-3 text-sm text-zinc-400">Канал: <span className="text-zinc-200">{channelTitle}</span>. Видео собирается из аудио и обложки и загружается напрямую.</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select className="input sm:w-56" value={privacy} onChange={(e) => setPrivacy(e.target.value as Privacy)} aria-label="Доступ к видео">
                    <option value="unlisted">По ссылке (unlisted)</option>
                    <option value="public">Открытое</option>
                    <option value="private">Закрытое</option>
                  </select>
                  <button className="btn-primary" disabled={busy || !beat.audio_path || beat.audio_size <= 0} onClick={() => (published ? setConfirm(true) : publish())}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : beat.yt_status === 'error' ? <RefreshCw className="h-4 w-4" /> : <Youtube className="h-4 w-4" />}
                    {beat.yt_status === 'error' ? 'Повторить попытку' : published ? 'Опубликовать ещё раз' : 'Опубликовать на YouTube'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-zinc-500">По умолчанию выбрано «Открытое». Если проект Google API не прошёл аудит, YouTube может принудительно ограничить видимость; тогда проверьте доступ в YouTube Studio.</p>
              </>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <p className="text-sm text-zinc-400">Чтобы публиковать автоматически, подключите свой YouTube-аккаунт (OAuth 2.0).</p>
                <a href="/api/youtube/connect" className="btn-primary shrink-0">Подключить YouTube</a>
              </div>
            )}
          </div>

          {/* Альтернатива — TuneToTube вручную */}
          {!published && (
            <div className="border-t border-line pt-4">
              <div className="mb-1 text-sm font-medium text-white">Через TuneToTube (вручную)</div>
              <p className="mb-3 text-sm text-zinc-400">
                У TuneToTube нет публичного API, поэтому автоматическая отправка невозможна. Мы подготовим название, описание, теги, аудио и обложку —
                вы загрузите их на сайте сервиса, а затем вставите сюда ссылку на готовое видео.
              </p>
              {!kit && !manualWaiting && (
                <button className="btn-ghost" disabled={busy || !beat.audio_path || beat.audio_size <= 0} onClick={() => tunetotube({ action: 'prepare' })}>Подготовить материалы для TuneToTube</button>
              )}
              {!kit && manualWaiting && (
                <button className="btn-ghost" disabled={busy || !beat.audio_path || beat.audio_size <= 0} onClick={() => tunetotube({ action: 'prepare' })}>Показать материалы ещё раз</button>
              )}
              {kit && (
                <div className="space-y-4 rounded-xl border border-line bg-surface2 p-4">
                  {!kit.audioIsMp3 && <Alert tone="amber">Бесплатный тариф TuneToTube принимает только MP3. Для WAV/FLAC/M4A понадобится платный тариф или конвертация в MP3.</Alert>}
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn text={kit.title} label="Название" />
                    <CopyBtn text={kit.description} label="Описание" />
                    {kit.tags && <CopyBtn text={kit.tags} label="Теги" />}
                    {kit.audioUrl && <a className="btn-ghost px-2.5 py-1.5 text-xs" href={kit.audioUrl}><Download className="h-3.5 w-3.5" /> Аудио</a>}
                    {kit.coverUrl && <a className="btn-ghost px-2.5 py-1.5 text-xs" href={kit.coverUrl}><Download className="h-3.5 w-3.5" /> Обложка</a>}
                  </div>
                  <a href={kit.site} target="_blank" rel="noopener noreferrer" className="btn-primary w-fit"><ExternalLink className="h-4 w-4" /> Открыть TuneToTube</a>
                  <div>
                    <label className="label" htmlFor="yt-link">Ссылка на опубликованное видео</label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input id="yt-link" className="input" placeholder="https://www.youtube.com/watch?v=…" value={link} onChange={(e) => setLink(e.target.value)} />
                      <button className="btn-ghost shrink-0" disabled={busy || !link.trim()} onClick={() => tunetotube({ action: 'complete', url: link })}>Я опубликовал</button>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">Статус «Опубликовано» ставится только по вашей ссылке — мы не можем проверить TuneToTube автоматически.</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Опубликовать ещё раз?">
        <p className="text-sm text-zinc-300">Этот бит уже опубликован. Повторная публикация создаст на YouTube второе видео, а старое останется. Продолжить?</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirm(false)}>Отмена</button>
          <button className="btn-primary" disabled={busy} onClick={() => publish(true)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Да, опубликовать</button>
        </div>
      </Modal>
    </section>
  );
}
