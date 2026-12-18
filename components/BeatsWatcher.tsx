'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

interface Snap { id: string; yt: string; tt: string }

/**
 * Опрашивает статусы битов, которые сейчас в работе, и обновляет страницу, когда что-то изменилось.
 * Ничего не выдумывает: показывает ровно то, что записано в БД.
 */
export function BeatsWatcher({ beats }: { beats: Snap[] }) {
  const router = useRouter();
  const ref = useRef(beats);
  ref.current = beats;
  const key = beats.map((b) => `${b.id}:${b.yt}:${b.tt}`).join('|');

  useEffect(() => {
    if (!beats.length) return;
    let stop = false;
    const tick = async () => {
      const results = await Promise.all(
        ref.current.map((b) =>
          fetch(`/api/beats/${b.id}`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ),
      );
      if (stop) return;
      const changed = results.some((r, i) => r && (r.yt_status !== ref.current[i].yt || r.tt_status !== ref.current[i].tt));
      if (changed) router.refresh();
    };
    const t = setInterval(tick, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return null;
}
