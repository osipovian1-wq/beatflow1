'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Film, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { Alert, Modal, TtBadge } from '@/components/ui';
import { TikTokSettingsForm } from '@/components/TikTokSettingsForm';
import { normalizeSettings, type TikTokSettings } from '@/lib/tiktok-settings';
import { TT_BUSY, type Beat } from '@/lib/types';
import { formatDate } from '@/lib/format';

export function TikTokPanel({ beat, videoUrl }: { beat: Beat; videoUrl: string | null }) {
  const router = useRouter();
  const [settings, setSettings] = useState<TikTokSettings>(() => {
    const saved = normalizeSettings(beat.tt_settings);
    return { ...saved, overlayText: saved.overlayText ?? beat.title };
  });
  const [open, setOpen] = useState(false);
  const [confirmRender, setConfirmRender] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rendering = TT_BUSY.includes(beat.tt_status);

  async function rerender() {
    if (busy) return;
    if (!beat.audio_path || beat.audio_size <= 0) {
      setError('Исходный аудиофайл уже очищен по сроку хранения. Создать видео повторно нельзя.');
      setConfirmRender(false);
      return;
    }
    setConfirmRender(false);
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/beats/${beat.id}/tiktok`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ settings }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Ошибка ${r.status}`);
      setOpen(false);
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
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Film className="h-5 w-5 text-accent-soft" /> TikTok-видео</h2>
        <TtBadge status={beat.tt_status} />
      </div>

      {rendering && (
        <Alert tone="blue">
          <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />
            {beat.tt_status === 'pending' ? 'Видео в очереди на рендер…' : 'FFmpeg собирает видео 1080×1920. Обычно это занимает 1–2 минуты.'}
          </div>
        </Alert>
      )}
      {beat.tt_status === 'error' && (
        <Alert>
          <div className="font-medium">Не удалось создать видео</div>
          <p className="mt-1">Попробуйте создать ролик ещё раз. Если ошибка повторится, откройте технические подробности ниже.</p>
          {beat.tt_error && (
            <details className="mt-2 min-w-0">
              <summary className="cursor-pointer select-none text-xs text-red-200/80">Технические подробности</summary>
              <pre className="mt-2 max-h-48 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/20 p-2 text-xs leading-5 text-red-100/80">{beat.tt_error}</pre>
            </details>
          )}
        </Alert>
      )}
      {beat.tt_status === 'idle' && beat.tt_error?.toLowerCase().includes('автоматически') && (
        <Alert tone="blue">
          <div className="font-medium">Файлы очищены автоматически</div>
          <div className="mt-1">{beat.tt_error} Исходный бит и обложка сохранены.</div>
        </Alert>
      )}
      {(!beat.audio_path || beat.audio_size <= 0) && <div className="mt-3"><Alert tone="amber"><div className="font-medium">Исходный аудиофайл очищен</div><div className="mt-1">{beat.tt_error?.includes('после скачивания') ? 'Файл удалён после скачивания TikTok-видео и публикации на YouTube. Карточка релиза, обложка и ссылка на YouTube сохранены.' : 'Файл автоматически удалён по сроку хранения для экономии места. Карточка релиза и обложка сохранены, но скачать исходник или создать новое TikTok-видео уже нельзя.'}</div></Alert></div>}
      {error && <div className="mt-3"><Alert>{error}</Alert></div>}

      <div className="mt-4 grid min-w-0 gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[220px]">
          <div className="aspect-[9/16] overflow-hidden rounded-2xl border border-line bg-black">
            {videoUrl && beat.tt_status !== 'pending' && beat.tt_status !== 'rendering' ? (
              <video key={videoUrl} src={videoUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />
            ) : (
              <div className="grid h-full place-items-center px-4 text-center text-xs text-zinc-500">
                {rendering ? 'Идёт рендер…' : 'Предпросмотр появится после создания видео'}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="text-sm text-zinc-400">
            1080×1920 · MP4 · 9:16 · до 35 секунд аудио
            {beat.tt_created_at && <div className="mt-1 text-xs text-zinc-500">Версия {beat.tt_version} · {formatDate(beat.tt_created_at, true)}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            {beat.tt_status === 'ready' && (
              <a className="btn-primary" href={`/api/beats/${beat.id}/download?kind=tiktok`}><Download className="h-4 w-4" /> Скачать видео</a>
            )}
            <button className="btn-ghost" disabled={rendering || busy || !beat.audio_path || beat.audio_size <= 0} onClick={() => setConfirmRender(true)}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {beat.tt_status === 'idle' ? 'Создать видео' : 'Пересоздать видео'}
            </button>
            <button className="btn-ghost" disabled={rendering || !beat.audio_path || beat.audio_size <= 0} onClick={() => setOpen((o) => !o)}><Settings2 className="h-4 w-4" /> Настройки</button>
          </div>

          {open && (
            <div className="rounded-xl border border-line bg-surface2 p-4">
              <TikTokSettingsForm value={settings} onChange={setSettings} audioDuration={beat.audio_duration} />
              <button className="btn-primary mt-4" disabled={busy || !beat.audio_path || beat.audio_size <= 0} onClick={() => setConfirmRender(true)}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Создать новую версию
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal open={confirmRender} onClose={() => setConfirmRender(false)} title="Создать TikTok-видео?">
        <p className="text-sm leading-6 text-zinc-400">
          Запустить рендер вертикального видео 9:16 для этого бита? Обработка начнётся только после подтверждения.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmRender(false)}>Нет, отмена</button>
          <button className="btn-primary" disabled={busy} onClick={rerender}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Да, создать видео
          </button>
        </div>
      </Modal>
    </section>
  );
}
