'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, CheckCircle2, Cpu, Loader2, RefreshCw, Trash2,
} from 'lucide-react';

type MemorySnapshot = {
  source: 'container' | 'node-process';
  usedBytes: number;
  limitBytes: number | null;
  freeBytes: number | null;
  percent: number | null;
  node: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    heapLimitBytes: number;
    externalBytes: number;
    arrayBuffersBytes: number;
  };
  updatedAt: string;
  isAdmin: boolean;
  gcAvailable: boolean;
};

type MemorySample = { at: string; usedBytes: number; percent: number | null };

function formatBytes(bytes: number | null | undefined) {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes >= 1_000_000_000) return (bytes / 1_000_000_000).toFixed(2) + ' GB';
  if (bytes >= 1_000_000) return (bytes / 1_000_000).toFixed(1) + ' MB';
  if (bytes >= 1_000) return (bytes / 1_000).toFixed(0) + ' KB';
  return bytes + ' B';
}

function percentLabel(value: number | null) {
  return value === null ? 'Лимит не определён' : value.toFixed(1) + '%';
}

export function ServerMemoryManager() {
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null);
  const [history, setHistory] = useState<MemorySample[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/server/memory', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось получить статистику RAM.');
      const next = data as MemorySnapshot;
      setSnapshot(next);
      setHistory((old) => [...old, {
        at: next.updatedAt,
        usedBytes: next.usedBytes,
        percent: next.percent,
      }].slice(-20));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const peakBytes = useMemo(
    () => history.reduce((peak, item) => Math.max(peak, item.usedBytes), snapshot?.usedBytes ?? 0),
    [history, snapshot],
  );

  const clearUnusedMemory = async () => {
    if (!snapshot?.isAdmin || cleaning || !snapshot.gcAvailable) return;
    const confirmed = window.confirm(
      'Запустить сборщик мусора Node.js? Он попробует освободить объекты, которые больше не используются. Активные генерации и FFmpeg-задачи не будут остановлены. Это не перезапуск сервера.'
    );
    if (!confirmed) return;

    setCleaning(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/server/memory', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось освободить память.');
      const next = data.after as MemorySnapshot;
      setSnapshot(next);
      setHistory((old) => [...old, {
        at: next.updatedAt,
        usedBytes: next.usedBytes,
        percent: next.percent,
      }].slice(-20));
      setNotice('Сборка мусора выполнена. Освобождено из JS heap по замеру: ' + formatBytes(data.heapFreedBytes) + '.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCleaning(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <section className="card flex items-center gap-3 p-6 text-sm text-zinc-400">
        <Loader2 className="h-5 w-5 animate-spin" /> Получаем статистику оперативной памяти…
      </section>
    );
  }

  if (!snapshot) {
    return (
      <section className="card p-5 sm:p-6">
        <div className="mb-3 flex items-center gap-2 text-amber-200">
          <AlertTriangle className="h-5 w-5" /> Не удалось загрузить статистику RAM
        </div>
        <p className="mb-4 text-sm text-zinc-400">{error || 'Попробуйте обновить страницу.'}</p>
        <button onClick={() => void refresh()} className="btn-ghost">
          <RefreshCw className="h-4 w-4" /> Повторить
        </button>
      </section>
    );
  }

  const percent = snapshot.percent;
  const critical = percent !== null && percent >= 85;
  const warning = percent !== null && percent >= 70;
  const heapPercent = snapshot.node.heapLimitBytes > 0
    ? Math.min(100, (snapshot.node.heapUsedBytes / snapshot.node.heapLimitBytes) * 100)
    : 0;
  const barColor = critical ? 'bg-red-400' : warning ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <section className="card overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-zinc-400">
            <Activity className="h-4 w-4 text-accent-soft" /> Оперативная память сервера
          </div>
          <div className="text-3xl font-semibold tracking-tight text-white">
            {formatBytes(snapshot.usedBytes)}
            <span className="ml-2 text-base font-normal text-zinc-500">/ {formatBytes(snapshot.limitBytes)}</span>
          </div>
          <div className="mt-1 text-sm text-zinc-400">
            {percentLabel(percent)} использовано · {snapshot.source === 'container' ? 'весь контейнер Render' : 'только процесс Node.js'}
          </div>
        </div>
        <button onClick={() => void refresh()} disabled={refreshing || cleaning} className="btn-ghost px-3 py-2 text-xs">
          <RefreshCw className={'h-4 w-4 ' + (refreshing ? 'animate-spin' : '')} /> Обновить
        </button>
      </div>

      {percent !== null && (
        <>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10">
            <div className={'h-full rounded-full transition-all ' + barColor} style={{ width: Math.min(100, percent) + '%' }} />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-zinc-500">
            <span>Свободно: {formatBytes(snapshot.freeBytes)}</span>
            <span>Порог предупреждения: 70%</span>
          </div>
        </>
      )}

      {critical ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Критическая нагрузка RAM. Не запускайте новые генерации; дождитесь завершения активных задач.
        </div>
      ) : warning ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Памяти остаётся мало. Лучше ограничить одновременные генерации видео.
        </div>
      ) : (
        <div className="mt-4 flex items-start gap-2 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          Критической нагрузки RAM сейчас нет.
        </div>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface2 p-3">
          <Cpu className="mb-2 h-4 w-4 text-zinc-400" />
          <div className="text-xs text-zinc-500">RSS процесса Node.js</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-white">{formatBytes(snapshot.node.rssBytes)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface2 p-3">
          <Activity className="mb-2 h-4 w-4 text-zinc-400" />
          <div className="text-xs text-zinc-500">JS heap используется</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-white">{formatBytes(snapshot.node.heapUsedBytes)}</div>
          <div className="mt-1 text-[11px] text-zinc-500">из {formatBytes(snapshot.node.heapLimitBytes)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface2 p-3">
          <Cpu className="mb-2 h-4 w-4 text-zinc-400" />
          <div className="text-xs text-zinc-500">Внешняя память Node.js</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-white">{formatBytes(snapshot.node.externalBytes)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface2 p-3">
          <Activity className="mb-2 h-4 w-4 text-zinc-400" />
          <div className="text-xs text-zinc-500">Пик на этой странице</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-white">{formatBytes(peakBytes)}</div>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-line bg-white/[0.03] p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="text-sm font-medium text-white">История RAM</div>
          <div className="text-[11px] text-zinc-500">Последние 10 минут · обновление 30 сек.</div>
        </div>
        <div className="flex h-16 items-end gap-1" role="img" aria-label="История использования оперативной памяти">
          {history.map((point, index) => {
            const height = point.percent === null ? 4 : Math.max(4, Math.min(100, point.percent));
            return (
              <div
                key={point.at + '-' + index}
                title={new Date(point.at).toLocaleTimeString() + ' · ' + formatBytes(point.usedBytes)}
                className={'min-w-0 flex-1 rounded-t-sm ' + (point.percent !== null && point.percent >= 85 ? 'bg-red-400' : point.percent !== null && point.percent >= 70 ? 'bg-amber-400' : 'bg-accent')}
                style={{ height: height + '%' }}
              />
            );
          })}
          {history.length === 0 && <span className="text-xs text-zinc-500">Собираем первые замеры…</span>}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        {snapshot.isAdmin ? (
          <button onClick={() => void clearUnusedMemory()} disabled={cleaning || refreshing || !snapshot.gcAvailable} className="btn-primary">
            {cleaning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {cleaning ? 'Освобождаем…' : 'Очистить неиспользуемую RAM'}
          </button>
        ) : (
          <p className="text-xs text-zinc-500">Очистка памяти доступна только администратору BeatFlow.</p>
        )}
        {!snapshot.gcAvailable && snapshot.isAdmin && (
          <span className="text-xs text-amber-200">Сборщик мусора недоступен в текущем запуске Node.js.</span>
        )}
        <span className="text-xs text-zinc-500">
          Последнее обновление: {new Date(snapshot.updatedAt).toLocaleTimeString()}
        </span>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-white/[0.03] p-3 text-xs leading-5 text-zinc-400">
        Кнопка запускает сборщик мусора Node.js: он освобождает только объекты, которые больше не используются. Активные рендеры FFmpeg не останавливаются, а их память освобождается после завершения задач. История на графике накапливается, пока страница открыта.
      </div>

      {notice && <p className="mt-3 text-sm text-emerald-200">{notice}</p>}
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
    </section>
  );
}
