'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, Upload, Disc3, SlidersHorizontal, History, Settings,
  LogOut, AudioWaveform, Snowflake, Activity,
} from 'lucide-react';
import clsx from 'clsx';
import { useSnow } from '@/components/BackgroundFX';
import { StorageIndicator } from '@/components/StorageIndicator';

const NAV = [
  { href: '/', label: 'Панель', mobileLabel: 'Главная', icon: LayoutDashboard },
  { href: '/upload', label: 'Загрузить', mobileLabel: 'Загрузить', icon: Upload },
  { href: '/releases', label: 'Мои релизы', mobileLabel: 'Релизы', icon: Disc3 },
  { href: '/presets', label: 'Пресеты', mobileLabel: 'Пресеты', icon: SlidersHorizontal },
  { href: '/history', label: 'История', mobileLabel: 'История', icon: History },
  { href: '/storage', label: 'Ресурсы', mobileLabel: 'Ресурсы', icon: Activity },
  { href: '/settings', label: 'Настройки', mobileLabel: 'Настройки', icon: Settings },
];

function SnowToggle() {
  const { enabled, toggle } = useSnow();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      className={clsx(
        'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition',
        enabled
          ? 'border-sky-400/30 bg-sky-400/10 text-sky-200'
          : 'border-line bg-surface2 text-zinc-300 hover:border-accent/50 hover:text-white',
      )}
    >
      <Snowflake className="h-4 w-4" />
      <span className="hidden sm:inline">{enabled ? 'Снег включён' : 'Включить снег'}</span>
    </button>
  );
}

export function Shell({ email, children }: { email: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => href === '/' ? path === '/' : path.startsWith(href);

  return (
    <div className="min-h-dvh w-full min-w-0 md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-bg/70 p-4 backdrop-blur-xl md:flex">
        <Link href="/" className="mb-8 flex items-center gap-3 px-2 pt-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-accent to-indigo-500 shadow-glow">
            <AudioWaveform className="h-5 w-5 text-white" />
          </span>
          <span>
            <span className="block text-lg font-semibold tracking-tight text-white">BeatFlow</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500">music workspace</span>
          </span>
        </Link>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}
              className={clsx(
                'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                active(href) ? 'text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white',
              )}>
              {active(href) && (
                <motion.span layoutId="nav-pill"
                  className="absolute inset-0 rounded-xl border border-accent/30 bg-accent/15"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
              )}
              <Icon className="relative h-4 w-4" />
              <span className="relative">{label}</span>
            </Link>
          ))}
        </nav>

        <div className="border-t border-line pt-3">
          <div className="truncate px-2 pb-2 text-xs text-zinc-500">{email}</div>
          <form action="/auth/signout" method="post">
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-400 transition hover:bg-white/5 hover:text-white">
              <LogOut className="h-4 w-4" /> Выйти
            </button>
          </form>
        </div>
      </aside>

      <main className="w-full min-w-0 max-w-full overflow-x-hidden px-4 pb-28 pt-5 sm:px-6 md:pb-10 lg:px-10 lg:pt-8">
        <div className="mx-auto w-full min-w-0 max-w-6xl">
          <header className="mb-6 flex min-w-0 items-center justify-between gap-2 border-b border-line/80 pb-4">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-white">BeatFlow Studio</div>
              <div className="mt-0.5 hidden text-xs text-zinc-500 sm:block">Твоя музыка — в одном месте</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StorageIndicator />
              <SnowToggle />
            </div>
          </header>
          {children}
          <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-5 text-xs text-zinc-500">
            <span>© 2026 BeatFlow</span>
            <nav aria-label="Юридическая информация" className="flex flex-wrap gap-4">
              <Link href="/about" className="hover:text-white">О сервисе</Link>
              <Link href="/terms" className="hover:text-white">Условия использования</Link>
              <Link href="/privacy" className="hover:text-white">Конфиденциальность</Link>
              <Link href="/data-deletion" className="hover:text-white">Удаление данных</Link>
            </nav>
          </footer>
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-7 border-t border-line bg-bg/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.map(({ href, mobileLabel, icon: Icon }) => (
          <Link key={href} href={href}
            className={clsx('flex flex-col items-center gap-1 py-2.5 text-[10px]', active(href) ? 'text-accent-soft' : 'text-zinc-500')}>
            <Icon className="h-5 w-5" />
            <span className="text-[9px] leading-tight">{mobileLabel}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
