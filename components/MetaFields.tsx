'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import type { SocialLinks } from '@/lib/types';

export interface Meta {
  title: string;
  description: string;
  bpm: string;
  musical_key: string;
  genre: string;
  tags: string[];
  social_links: SocialLinks;
  contact_info: string;
}

export const EMPTY_META: Meta = {
  title: '', description: '', bpm: '', musical_key: '', genre: '', tags: [], social_links: {}, contact_info: '',
};

const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].flatMap((k) => [`${k} minor`, `${k} major`]);

const SOCIALS: Array<[keyof SocialLinks, string]> = [
  ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['soundcloud', 'SoundCloud'],
  ['beatstars', 'BeatStars'], ['telegram', 'Telegram'], ['website', 'Сайт'],
];

export function TagsInput({ value, onChange }: { value: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(/[,\n]/).map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
    if (!parts.length) return;
    onChange([...new Set([...value, ...parts])].slice(0, 30));
    setDraft('');
  };
  return (
    <div className="input flex flex-wrap items-center gap-1.5 !py-2">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-accent/20 px-2 py-1 text-xs text-accent-soft">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Убрать ${t}`}><X className="h-3 w-3" /></button>
        </span>
      ))}
      <input
        className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-500"
        placeholder={value.length ? '' : 'trap, dark, type beat — Enter или запятая'}
        value={draft}
        onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); add(draft); }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => add(draft)}
      />
    </div>
  );
}

/** Общий набор полей для мастера загрузки, редактирования релиза и пресета. */
export function MetaFields({
  value, onChange, titleLabel = 'Название (Beat Title)', requiredMark = true,
}: { value: Meta; onChange: (m: Meta) => void; titleLabel?: string; requiredMark?: boolean }) {
  const set = <K extends keyof Meta>(k: K, v: Meta[K]) => onChange({ ...value, [k]: v });
  const star = requiredMark ? <span className="text-accent-soft"> *</span> : null;

  return (
    <div className="space-y-5">
      <div>
        <label className="label" htmlFor="m-title">{titleLabel}{star}</label>
        <input id="m-title" className="input" maxLength={100} value={value.title} onChange={(e) => set('title', e.target.value)}
          placeholder="[FREE] Dark Trap Type Beat — «Midnight»" />
      </div>
      <div>
        <label className="label" htmlFor="m-desc">Описание (Description){star}</label>
        <textarea id="m-desc" className="input min-h-40 resize-y" maxLength={4500} value={value.description}
          onChange={(e) => set('description', e.target.value)}
          placeholder={'Условия использования, как купить лицензию, как связаться…'} />
        <div className="mt-1 text-right text-xs text-zinc-500">{value.description.length}/4500</div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="m-bpm">BPM</label>
          <input id="m-bpm" className="input" inputMode="numeric" value={value.bpm}
            onChange={(e) => set('bpm', e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="140" />
        </div>
        <div>
          <label className="label" htmlFor="m-key">Тональность</label>
          <input id="m-key" className="input" list="keys" value={value.musical_key} onChange={(e) => set('musical_key', e.target.value)} placeholder="F# minor" />
          <datalist id="keys">{KEYS.map((k) => <option key={k} value={k} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="m-genre">Жанр</label>
          <input id="m-genre" className="input" value={value.genre} onChange={(e) => set('genre', e.target.value)} placeholder="Trap" />
        </div>
      </div>

      <div>
        <label className="label">Теги</label>
        <TagsInput value={value.tags} onChange={(t) => set('tags', t)} />
      </div>

      <div>
        <label className="label">Ссылки на соцсети</label>
        <div className="grid gap-3 sm:grid-cols-2">
          {SOCIALS.map(([k, name]) => (
            <input key={k} className="input" aria-label={name} placeholder={`${name}: https://…`} inputMode="url"
              value={value.social_links[k] ?? ''}
              onChange={(e) => set('social_links', { ...value.social_links, [k]: e.target.value })} />
          ))}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="m-contact">Контактная информация</label>
        <input id="m-contact" className="input" value={value.contact_info} onChange={(e) => set('contact_info', e.target.value)}
          placeholder="email@example.com · @telegram" />
      </div>
    </div>
  );
}

/** Превращает состояние формы в тело запроса к API. */
export function metaToPayload(m: Meta) {
  const links = Object.fromEntries(Object.entries(m.social_links).filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, (v as string).trim()]));
  return {
    title: m.title.trim(),
    description: m.description.trim(),
    bpm: m.bpm ? Number(m.bpm) : null,
    musical_key: m.musical_key.trim() || null,
    genre: m.genre.trim() || null,
    tags: m.tags,
    social_links: links,
    contact_info: m.contact_info.trim(),
  };
}
