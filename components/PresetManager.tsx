'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ImagePlus, Loader2, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { Alert, Empty, Modal } from '@/components/ui';
import { EMPTY_META, MetaFields, metaToPayload, type Meta } from '@/components/MetaFields';
import { IMAGE_EXT, MAX_IMAGE_BYTES, type Preset } from '@/lib/types';
import { extOf } from '@/lib/format';

interface Draft {
  id?: string;
  name: string;
  meta: Meta;
  coverPath: string | null; // текущий путь в хранилище
  coverFile?: File;
  coverPreview: string | null;
}

const blank = (): Draft => ({ name: '', meta: { ...EMPTY_META }, coverPath: null, coverPreview: null });

export function PresetManager({ userId, presets, covers }: { userId: string; presets: Preset[]; covers: Record<string, string> }) {
  const router = useRouter();
  const sb = useMemo(() => supabaseBrowser(), []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Preset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function edit(p: Preset) {
    setError(null);
    setDraft({
      id: p.id, name: p.name, coverPath: p.cover_path, coverPreview: p.cover_path ? covers[p.cover_path] ?? null : null,
      meta: {
        title: p.title_template, description: p.description, bpm: p.bpm ? String(p.bpm) : '', musical_key: p.musical_key ?? '',
        genre: p.genre ?? '', tags: p.tags, social_links: p.social_links, contact_info: p.contact_info,
      },
    });
  }

  function pickCover(f: File | undefined) {
    if (!f || !draft) return;
    if (!(IMAGE_EXT as readonly string[]).includes(extOf(f.name))) return setError('Обложка должна быть PNG, JPG или WEBP.');
    if (f.size > MAX_IMAGE_BYTES) return setError('Обложка больше 15 МБ.');
    setError(null);
    setDraft({ ...draft, coverFile: f, coverPreview: URL.createObjectURL(f) });
  }

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) return setError('Дайте пресету название.');
    setBusy(true); setError(null);
    try {
      let coverPath = draft.coverPath;
      const oldPath = draft.coverPath;
      if (draft.coverFile) {
        coverPath = `${userId}/preset-${crypto.randomUUID()}.${extOf(draft.coverFile.name)}`;
        const up = await sb.storage.from('covers').upload(coverPath, draft.coverFile, { contentType: draft.coverFile.type || undefined });
        if (up.error) throw up.error;
      }
      const p = metaToPayload(draft.meta);
      const row = {
        name: draft.name.trim(), title_template: p.title, description: p.description, cover_path: coverPath,
        bpm: p.bpm, musical_key: p.musical_key, genre: p.genre, tags: p.tags, social_links: p.social_links, contact_info: p.contact_info,
      };
      const res = draft.id
        ? await sb.from('presets').update(row).eq('id', draft.id)
        : await sb.from('presets').insert({ ...row, user_id: userId });
      if (res.error) throw res.error;
      if (draft.coverFile && oldPath && oldPath !== coverPath) await sb.storage.from('covers').remove([oldPath]);
      setDraft(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) return;
    setBusy(true);
    const { error } = await sb.from('presets').delete().eq('id', confirmDelete.id);
    if (error) setError(error.message);
    else {
      if (confirmDelete.cover_path) await sb.storage.from('covers').remove([confirmDelete.cover_path]);
      setConfirmDelete(null);
      router.refresh();
    }
    setBusy(false);
  }

  return (
    <>
      <div className="mb-5 flex justify-end">
        <button className="btn-primary" onClick={() => { setError(null); setDraft(blank()); }}><Plus className="h-4 w-4" /> Новый пресет</button>
      </div>

      {presets.length === 0 ? (
        <Empty icon={<SlidersHorizontal className="h-10 w-10" />} title="Пресетов пока нет"
          hint="Пресет хранит название-шаблон, описание, обложку, теги и ссылки — чтобы не вводить одно и то же для каждого бита." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {presets.map((p, i) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.3) }} className="card flex gap-3 p-4">
              {p.cover_path && covers[p.cover_path]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={covers[p.cover_path]} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-surface2 text-zinc-600"><SlidersHorizontal className="h-6 w-6" /></div>}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-white">{p.name}</div>
                <div className="truncate text-xs text-zinc-500">{p.title_template || 'без шаблона названия'}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.tags.slice(0, 3).map((t) => <span key={t} className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent-soft">{t}</span>)}
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => edit(p)}><Pencil className="h-3.5 w-3.5" /> Изменить</button>
                  <button className="btn-danger px-2.5 py-1.5 text-xs" onClick={() => setConfirmDelete(p)} aria-label="Удалить"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={() => !busy && setDraft(null)} title={draft?.id ? 'Изменить пресет' : 'Новый пресет'}>
        {draft && (
          <div className="space-y-5">
            {error && <Alert>{error}</Alert>}
            <div>
              <label className="label" htmlFor="p-name">Название пресета <span className="text-accent-soft">*</span></label>
              <input id="p-name" className="input" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Dark Trap" />
            </div>
            <div>
              <div className="label">Обложка по умолчанию</div>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => fileRef.current?.click()} className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-line hover:border-accent">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {draft.coverPreview ? <img src={draft.coverPreview} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-zinc-500" />}
                </button>
                <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>{draft.coverPreview ? 'Заменить' : 'Выбрать'}</button>
                <input ref={fileRef} hidden type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => { pickCover(e.target.files?.[0]); e.target.value = ''; }} />
              </div>
            </div>
            <MetaFields value={draft.meta} onChange={(meta) => setDraft({ ...draft, meta })} titleLabel="Шаблон названия" requiredMark={false} />
            <div className="flex justify-end gap-2 pt-2">
              <button className="btn-ghost" disabled={busy} onClick={() => setDraft(null)}>Отмена</button>
              <button className="btn-primary" disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Удалить пресет?">
        <p className="text-sm text-zinc-300">Пресет «{confirmDelete?.name}» будет удалён вместе с его обложкой. Уже созданные биты не изменятся.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirmDelete(null)}>Отмена</button>
          <button className="btn-danger" disabled={busy} onClick={remove}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Удалить</button>
        </div>
      </Modal>
    </>
  );
}
