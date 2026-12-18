'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2 } from 'lucide-react';

export function YouTubeConnect({ connected, channelTitle, connectedAt }: { connected: boolean; channelTitle: string | null; connectedAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function disconnect() {
    setBusy(true);
    await fetch('/api/youtube/disconnect', { method: 'POST' });
    setBusy(false);
    router.refresh();
  }

  if (!connected) return <a href="/api/youtube/connect" className="btn-primary">Подключить YouTube-аккаунт</a>;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 text-sm">
        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
        <div><div className="font-medium text-white">{channelTitle}</div><div className="text-xs text-zinc-500">Подключён {connectedAt}</div></div>
      </div>
      <button className="btn-danger" disabled={busy} onClick={disconnect}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Отключить</button>
    </div>
  );
}
