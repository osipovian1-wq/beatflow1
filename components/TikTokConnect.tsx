'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, Music2 } from 'lucide-react';

export function TikTokConnect({
  connected,
  displayName,
  avatarUrl,
  connectedAt,
}: {
  connected: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  connectedAt: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function disconnect() {
    if (!window.confirm('Отключить TikTok-аккаунт от BeatFlow?')) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/tiktok/disconnect', { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не удалось отключить TikTok.');
      if (data.warning) setError('Аккаунт удалён из BeatFlow, но TikTok не подтвердил отзыв токена: ' + data.warning);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {connected ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
            ) : (
              <div className="grid h-11 w-11 place-items-center rounded-full bg-surface2"><Music2 className="h-5 w-5 text-zinc-400" /></div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-medium text-white">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">{displayName || 'TikTok подключён'}</span>
              </div>
              <div className="text-xs text-zinc-500">Подключён {connectedAt || '—'}</div>
            </div>
          </div>
          <button className="btn-danger" disabled={busy} onClick={disconnect}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Отключить
          </button>
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Подключение не требуется. Скачивайте готовое MP4-видео из BeatFlow и загружайте его в TikTok вручную.</p>
      )}
      {error && <p className="text-sm text-amber-200">{error}</p>}
    </div>
  );
}
