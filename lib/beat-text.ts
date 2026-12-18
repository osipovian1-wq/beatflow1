import type { Beat } from '@/lib/types';

/** Собирает описание для YouTube/TuneToTube из данных бита. */
export function composeDescription(b: Pick<Beat, 'description' | 'bpm' | 'musical_key' | 'genre' | 'tags' | 'social_links' | 'contact_info'>): string {
  const parts: string[] = [b.description.trim()];
  const info: string[] = [];
  if (b.bpm) info.push(`BPM: ${b.bpm}`);
  if (b.musical_key) info.push(`Key: ${b.musical_key}`);
  if (b.genre) info.push(`Genre: ${b.genre}`);
  if (info.length) parts.push(info.join('\n'));

  const labels: Record<string, string> = {
    instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', soundcloud: 'SoundCloud',
    beatstars: 'BeatStars', telegram: 'Telegram', website: 'Website',
  };
  const links = Object.entries(b.social_links ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => `${labels[k] ?? k}: ${v}`);
  if (links.length) parts.push(links.join('\n'));
  if (b.contact_info?.trim()) parts.push(`Contact: ${b.contact_info.trim()}`);
  if (b.tags?.length) parts.push(b.tags.map((t) => `#${t.replace(/\s+/g, '')}`).join(' '));

  // Ограничение YouTube — 5000 байт; `<` и `>` в описании запрещены.
  let text = parts.join('\n\n').replace(/[<>]/g, '');
  while (Buffer.byteLength(text, 'utf8') > 4900) text = text.slice(0, -50);
  return text;
}

/** Теги YouTube: суммарно не более 500 символов. */
export function youtubeTags(tags: string[]): string[] {
  const out: string[] = [];
  let len = 0;
  for (const t of tags) {
    const clean = t.replace(/[<>]/g, '').trim();
    if (!clean) continue;
    len += clean.length + (clean.includes(' ') ? 3 : 1);
    if (len > 480) break;
    out.push(clean);
  }
  return out;
}
