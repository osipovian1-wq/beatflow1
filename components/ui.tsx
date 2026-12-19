'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { YT_LABEL, TT_LABEL, type YtStatus, type TtStatus } from '@/lib/types';

export function FadeIn({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const TONE: Record<string, string> = {
  gray: 'border-zinc-600/40 bg-zinc-500/10 text-zinc-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  blue: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  green: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  red: 'border-red-500/30 bg-red-500/10 text-red-300',
};

function Badge({ tone, busy, children }: { tone: string; busy?: boolean; children: React.ReactNode }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', TONE[tone])}>
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function YtBadge({ status }: { status: YtStatus }) {
  const tone = status === 'published' ? 'green' : status === 'error' ? 'red' : status === 'pending' ? 'amber' : status === 'idle' ? 'gray' : 'blue';
  return <Badge tone={tone} busy={['preparing', 'uploading', 'processing'].includes(status)}>YouTube: {YT_LABEL[status]}</Badge>;
}

export function TtBadge({ status }: { status: TtStatus }) {
  const tone = status === 'ready' ? 'green' : status === 'error' ? 'red' : status === 'idle' ? 'gray' : 'blue';
  return <Badge tone={tone} busy={['pending', 'rendering'].includes(status)}>TikTok: {TT_LABEL[status]}</Badge>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            className="card max-h-[92dvh] w-full max-w-2xl overflow-y-auto bg-surface p-5 sm:p-6"
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 300 }}
            role="dialog" aria-modal="true" aria-label={title}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              <button onClick={onClose} className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white" aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Alert({ tone = 'red', children }: { tone?: 'red' | 'amber' | 'green' | 'blue'; children: React.ReactNode }) {
  return <div className={clsx('min-w-0 max-w-full break-words [overflow-wrap:anywhere] rounded-xl border px-3.5 py-3 text-sm', TONE[tone])}>{children}</div>;
}

export function Empty({ icon, title, hint, action }: { icon: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="text-accent-soft">{icon}</div>
      <div className="text-base font-medium text-white">{title}</div>
      {hint && <div className="max-w-sm text-sm text-zinc-400">{hint}</div>}
      {action}
    </div>
  );
}
