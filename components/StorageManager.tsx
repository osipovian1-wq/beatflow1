'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, HardDrive, Loader2, RefreshCw,
  ShieldCheck, Trash2, Video, Music2, Image as ImageIcon, Power,
} from 'lucide-react';

type BucketUsage = { name: string; bytes: number; objects: number };
type Usage = {
  plan: string;
  quotaBytes: number;
  usedBytes: number;
  freeBytes: number;
  percent: number;
  objectCount: number;
  buckets: BucketUsage[];
  autoCleanupEnabled: boolean;
  isAdmin: boolean;
  retention: {
    tiktokRetentionDays: number;
    beatAudioRetentionDays: number;
    historyRetentionDays: number;
    cleanupIntervalMinutes: number;
  };
};

function formatBytes(bytes: number) {
  if (bytes >= 1_000_000_000) return (bytes / 1_000_000_000).toFixed(2) + ' GB';
  if (bytes >= 1_000_000) return (bytes / 1_000_000).toFixed(2) + ' MB';
  if (bytes >= 1_000) return (bytes / 1_000).toFixed(1) + ' KB';
  return bytes + ' B';
}

function bucketLabel(name: string) {
  if (name === 'audio') return 'Исходные биты';
  if (name === 'covers') return 'Обложки';
  if (name === 'videos') return 'TikTok-видео';
  return name;
}

function bucketIcon(name: string) {
  if (name === 'audio') return Music2;
  if (name === 'covers') return ImageIcon;
  if (name === 'videos') return Video;
  return HardDrive;
}

export function StorageManager() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/storage/usage', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось получить данные хранилища.');
      setUsage(data);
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
  }, [refresh]);

  const toggleCleanup = async () => {
    if (!usage?.isAdmin || savingToggle) return;
    const next = !usage.autoCleanupEnabled;
    setSavingToggle(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/storage/usage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoCleanupEnabled: next }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось изменить настройку.');
      setUsage((old) => old ? { ...old, autoCleanupEnabled: data.autoCleanupEnabled } : old);
      setNotice(next ? 'Автоматическая очистка включена.' : 'Автоматическая очистка выключена. Ручной запуск останется доступен администратору.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingToggle(false);
    }
  };

  const runCleanup = async () => {
    if (!usage?.isAdmin) return;
    const confirmed = window.confirm(
      'Запустить очистку старых файлов во всём BeatFlow? Будут удалены только файлы, вышедшие за сроки хранения. Аккаунты, пресеты, обложки и карточки релизов останутся.'
    );
    if (!confirmed) return;

    setCleaning(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/storage/cleanup', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось запустить очистку.');
      setNotice(data.alreadyRunning
        ? 'Очистка уже выполняется. Обновили данные хранилища.'
        : 'Очистка завершена. Обновляем данные хранилища.');
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCleaning(false);
    }
  };

  if (loading && !usage) {
    return (
      <div className="card flex items-center gap-3 p-6 text-sm text-zinc-400">
        <Loader2 className="h-5 w-5 animate-spin" /> Считаем занятое место…
      </div>
    );
  }

  if (!usage) {
    return (
      <div className="card p-6">
        <div className="mb-3 flex items-center gap-2 text-amber-200"><AlertTriangle className="h-5 w-5" /> Не удалось загрузить хранилище</div>
        <p className="mb-4 text-sm text-zinc-400">{error || 'Попробуй обновить страницу.'}</p>
        <button onClick={() => void refresh()} className="btn-ghost"><RefreshCw className="h-4 w-4" /> Повторить</button>
      </div>
    );
  }

  const percent = Math.max(0, Math.min(100, usage.percent));
  const warning = percent >= 80;
  const critical = percent >= 95;
  const barClass = critical ? 'bg-red-400' : warning ? 'bg-amber-400' : 'bg-accent';

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-zinc-400">
              <HardDrive className="h-4 w-4 text-accent-soft" /> Файловое хранилище сайта
            </div>
            <div className="text-3xl font-semibold tracking-tight text-white">{formatBytes(usage.freeBytes)}</div>
            <div className="mt-1 text-sm text-zinc-400">свободно из {formatBytes(usage.quotaBytes)} · тариф Supabase {usage.plan}</div>
          </div>
          <button onClick={() => void refresh()} disabled={refreshing || cleaning || savingToggle} className="btn-ghost px-3 py-2 text-xs">
            <RefreshCw className={'h-4 w-4 ' + (refreshing ? 'animate-spin' : '')} /> Обновить
          </button>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-400">Занято: <strong className="text-white">{formatBytes(usage.usedBytes)}</strong></span>
          <span className="font-medium tabular-nums text-white">{percent < 0.1 && percent > 0 ? '<0,1' : percent.toFixed(1)}%</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
          <div className={'h-full rounded-full transition-all ' + barClass} style={{ width: percent + '%' }} />
        </div>

        {critical ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Почти всё место занято. Очисти старые файлы, иначе новые загрузки могут перестать сохраняться.
          </div>
        ) : warning ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Свободного места становится мало. Запусти автоочистку и проверь крупные файлы.
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-2 text-sm text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            Места достаточно. Хранилище проверяется автоматически.
          </div>
        )}
        <p className="mt-4 text-xs leading-5 text-zinc-500">
          Учитываются файлы всех пользователей во всех Storage-бакетах проекта. Это облачное место для файлов, а не оперативная память сервера.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <Trash2 className="h-5 w-5 text-accent-soft" /> Автоочищение данных
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
              Автоматическая очистка устаревших файлов помогает не заполнять бесплатное хранилище.
            </p>
          </div>
          <span className={'rounded-full border px-3 py-1 text-xs ' + (usage.autoCleanupEnabled
            ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
            : 'border-amber-400/25 bg-amber-400/10 text-amber-200')}>
            {usage.autoCleanupEnabled ? 'Включено' : 'Выключено'}
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface2 p-3">
            <Video className="mb-2 h-4 w-4 text-zinc-400" />
            <div className="text-sm font-medium text-white">TikTok MP4</div>
            <div className="mt-1 text-xs text-zinc-400">Удаление через {usage.retention.tiktokRetentionDays} дней</div>
          </div>
          <div className="rounded-xl border border-line bg-surface2 p-3">
            <Music2 className="mb-2 h-4 w-4 text-zinc-400" />
            <div className="text-sm font-medium text-white">Исходные биты</div>
            <div className="mt-1 text-xs text-zinc-400">Удаление через {usage.retention.beatAudioRetentionDays} дней</div>
          </div>
          <div className="rounded-xl border border-line bg-surface2 p-3">
            <ShieldCheck className="mb-2 h-4 w-4 text-zinc-400" />
            <div className="text-sm font-medium text-white">История действий</div>
            <div className="mt-1 text-xs text-zinc-400">Удаление через {usage.retention.historyRetentionDays} дней</div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-white/[0.03] p-3 text-xs leading-5 text-zinc-400">
          Очистка удаляет только данные, вышедшие за сроки хранения. Аккаунты, YouTube-подключения, пресеты, обложки и карточки релизов не удаляются. Уже удалённый исходный бит восстановить нельзя.
        </div>

        {usage.isAdmin ? (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button onClick={() => void toggleCleanup()} disabled={savingToggle || cleaning} className="btn-ghost">
              {savingToggle ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
              {usage.autoCleanupEnabled ? 'Выключить автоочистку' : 'Включить автоочистку'}
            </button>
            <button onClick={() => void runCleanup()} disabled={cleaning || savingToggle} className="btn-primary">
              {cleaning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {cleaning ? 'Очищаем…' : 'Очистить просроченные данные'}
            </button>
          </div>
        ) : (
          <p className="mt-5 text-xs text-zinc-500">Глобальными настройками очистки управляет администратор BeatFlow.</p>
        )}

        {notice && <p className="mt-3 text-sm text-emerald-200">{notice}</p>}
        {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-white">Что занимает место</h2>
        <div className="divide-y divide-line">
          {usage.buckets.map((bucket) => {
            const Icon = bucketIcon(bucket.name);
            return (
              <div key={bucket.name} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-surface2">
                  <Icon className="h-4 w-4 text-zinc-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white">{bucketLabel(bucket.name)}</div>
                  <div className="text-xs text-zinc-500">{bucket.objects} файлов</div>
                </div>
                <div className="text-sm tabular-nums text-zinc-300">{formatBytes(bucket.bytes)}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm">
          <span className="text-zinc-400">Всего файлов</span>
          <strong className="text-white">{usage.objectCount}</strong>
        </div>
      </section>
    </div>
  );
}
