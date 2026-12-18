'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { LayoutDashboard, Upload, Disc3, SlidersHorizontal, History, Settings, LogOut, AudioWaveform } from 'lucide-react';
import clsx from 'clsx';

const NAV = [
  { href: '/', label: 'Панель', mobileLabel: 'Главная', icon: LayoutDashboard },
  { href: '/upload', label: 'Загрузить', mobileLabel: 'Загрузить', icon: Upload },
  { href: '/releases', label: 'Мои релизы', mobileLabel: 'Релизы', icon: Disc3 },
  { href: '/presets', label: 'Пресеты', mobileLabel: 'Пресеты', icon: SlidersHorizontal },
  { href: '/history', label: 'История', mobileLabel: 'История', icon: History },
  { href: '/settings', label: 'Настройки', mobileLabel: 'Настройки', icon: Settings },
];

export function Shell({ email, children }: { email: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[250px_1fr]">
      {/* Боковая панель — планшет и компьютер */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-bg/60 p-4 backdrop-blur md:flex">
        <Link href="/" className="mb-8 flex items-center gap-2.5 px-2 pt-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent to-indigo-500 shadow-glow">
            <AudioWaveform className="h-5 w-5 text-white" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-white">BeatFlow</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}
              className={clsx('relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                active(href) ? 'text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white')}>
              {active(href) && (
                <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl border border-accent/30 bg-accent/15"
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

      <main className="min-w-0 px-4 pb-28 pt-6 sm:px-6 md:pb-10 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Нижняя навигация — смартфон */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-bg/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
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
