'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertTriangle, HardDrive } from 'lucide-react';

type Usage = {
  usedBytes: number;
  freeBytes: number;
  percent: number;
};

function shortBytes(bytes: number) {
  if (bytes >= 1_000_000_000) return (bytes / 1_000_000_000).toFixed(2) + ' GB';
  if (bytes >= 1_000_000) return (bytes / 1_000_000).toFixed(1) + ' MB';
  if (bytes >= 1_000) return (bytes / 1_000).toFixed(0) + ' KB';
  return bytes + ' B';
}

export function StorageIndicator() {
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const response = await fetch('/api/storage/usage', { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        if (alive) setUsage(data);
      } catch {
        // The full storage page displays the error if the service is unavailable.
      }
    };
    void load();
    const timer = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!usage) return null;
  const warning = usage.percent >= 80;

  return (
    <Link
      href="/storage"
      title={'Занято ' + shortBytes(usage.usedBytes) + '. Свободно ' + shortBytes(usage.freeBytes)}
      className={
        'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ' +
        (warning
          ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
          : 'border-line bg-surface2 text-zinc-300 hover:border-accent/50 hover:text-white')
      }
    >
      {warning ? <AlertTriangle className="h-4 w-4" /> : <HardDrive className="h-4 w-4" />}
      <span className="hidden sm:inline">Свободно {shortBytes(usage.freeBytes)}</span>
      <span className="sm:hidden">{warning ? 'Мало места' : shortBytes(usage.freeBytes)}</span>
    </Link>
  );
}
