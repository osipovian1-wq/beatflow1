'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { Alert, Modal } from '@/components/ui';
import { MetaFields, metaToPayload, type Meta } from '@/components/MetaFields';
import type { Beat } from '@/lib/types';

export function ReleaseEditor({ beat }: { beat: Beat }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [meta, setMeta] = useState<Meta>({
    title: beat.title, description: beat.description, bpm: beat.bpm ? String(beat.bpm) : '', musical_key: beat.musical_key ?? '',
    genre: beat.genre ?? '', tags: beat.tags, social_links: beat.social_links, contact_info: beat.contact_info,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  async function save() {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/beats/${beat.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(metaToPayload(meta)) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Ошибка ${r.status}`);
      setEditing(false);
      router.refresh();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function del() {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/beats/${beat.id}`, { method: 'DELETE' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Ошибка ${r.status}`);
      router.replace('/releases');
      router.refresh();
    } catch (e) { setError((e as Error).message); setConfirmDel(false); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="flex gap-2">
        <button className="btn-ghost" onClick={() => { setError(null); setEditing(true); }}><Pencil className="h-4 w-4" /> Редактировать</button>
        <button className="btn-danger" onClick={() => setConfirmDel(true)} aria-label="Удалить релиз"><Trash2 className="h-4 w-4" /></button>
      </div>
      {error && !editing && <div className="mt-3"><Alert>{error}</Alert></div>}

      <Modal open={editing} onClose={() => !busy && setEditing(false)} title="Редактировать данные">
        <div className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Alert tone="amber">Изменения сохраняются в BeatFlow. Уже опубликованное видео на YouTube они не обновляют.</Alert>
          <MetaFields value={meta} onChange={setMeta} />
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" disabled={busy} onClick={() => setEditing(false)}>Отмена</button>
            <button className="btn-primary" disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить</button>
          </div>
        </div>
      </Modal>

      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title="Удалить релиз?">
        <p className="text-sm text-zinc-300">Аудио, обложка и TikTok-видео будут удалены из BeatFlow безвозвратно. Видео на YouTube останется.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmDel(false)}>Отмена</button>
          <button className="btn-danger" disabled={busy} onClick={del}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Удалить</button>
        </div>
      </Modal>
    </>
  );
}
