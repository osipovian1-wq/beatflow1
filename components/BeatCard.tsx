'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Music2, Download, ExternalLink } from 'lucide-react';
import { TtBadge, YtBadge } from '@/components/ui';
import { formatDate, formatDuration } from '@/lib/format';
import type { Beat } from '@/lib/types';

export function BeatCard({ beat, coverUrl, index = 0 }: { beat: Beat; coverUrl?: string; index?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.3) }}
      whileHover={{ y: -3 }}
      className="card group overflow-hidden"
    >
      <Link href={`/releases/${beat.id}`} className="block">
        <div className="relative aspect-square overflow-hidden bg-surface2">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt={beat.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          ) : (
            <div className="grid h-full place-items-center text-zinc-600"><Music2 className="h-10 w-10" /></div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
          <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] text-zinc-200">
            {formatDuration(beat.audio_duration)}
          </span>
        </div>
        <div className="space-y-2 p-3.5">
          <div className="truncate text-sm font-semibold text-white">{beat.title}</div>
          <div className="text-xs text-zinc-500">{formatDate(beat.created_at)}</div>
          <div className="flex flex-wrap gap-1.5">
            <YtBadge status={beat.yt_status} />
            <TtBadge status={beat.tt_status} />
          </div>
        </div>
      </Link>
      {(beat.yt_url || beat.tt_status === 'ready') && (
        <div className="flex gap-2 border-t border-line px-3.5 py-2.5 text-xs">
          {beat.yt_url && (
            <a href={beat.yt_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-soft hover:text-white">
              <ExternalLink className="h-3.5 w-3.5" /> YouTube
            </a>
          )}
          {beat.tt_status === 'ready' && (
            <a href={`/api/beats/${beat.id}/download?kind=tiktok`} className="ml-auto inline-flex items-center gap-1 text-zinc-300 hover:text-white">
              <Download className="h-3.5 w-3.5" /> TikTok MP4
            </a>
          )}
        </div>
      )}
    </motion.div>
  );
}
