import { z } from 'zod';

/** Проверка сигнатуры (magic bytes) — не доверяем расширению и MIME от клиента. */
export function sniffAudio(head: Uint8Array): 'mp3' | 'wav' | 'flac' | 'm4a' | null {
  const s = (a: number, b: number) => Buffer.from(head.subarray(a, b)).toString('latin1');
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WAVE') return 'wav';
  if (s(0, 4) === 'fLaC') return 'flac';
  if (s(4, 8) === 'ftyp') return 'm4a';
  if (s(0, 3) === 'ID3') return 'mp3';
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return 'mp3'; // MPEG frame sync
  return null;
}

export function sniffImage(head: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  const s = (a: number, b: number) => Buffer.from(head.subarray(a, b)).toString('latin1');
  if (head[0] === 0x89 && s(1, 4) === 'PNG') return 'png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'webp';
  return null;
}

const url = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Ссылка должна начинаться с http:// или https://')
  .optional();

export const socialLinksSchema = z
  .object({
    instagram: url,
    youtube: url,
    tiktok: url,
    soundcloud: url,
    beatstars: url,
    telegram: url,
    website: url,
  })
  .strict();

export const beatMetaSchema = z.object({
  title: z.string().trim().min(1, 'Укажите название').max(100, 'Название — не более 100 символов'),
  description: z.string().trim().min(1, 'Добавьте описание').max(4500),
  bpm: z.number().int().min(20).max(400).nullable().optional(),
  musical_key: z.string().trim().max(20).nullable().optional(),
  genre: z.string().trim().max(60).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  social_links: socialLinksSchema.default({}),
  contact_info: z.string().trim().max(300).default(''),
});

export const createBeatSchema = beatMetaSchema.extend({
  preset_id: z.string().uuid().nullable().optional(),
  audio: z.object({
    path: z.string().min(3).max(300),
    name: z.string().min(1).max(300),
    size: z.number().int().positive(),
  }),
  // Либо свежезагруженная обложка, либо обложка пресета (копируется сервером).
  cover: z.object({
    path: z.string().min(3).max(300),
    from_preset: z.boolean().default(false),
  }),
  tiktok: z.record(z.unknown()).optional(),
  autoTikTok: z.boolean().default(true),
});

export const publishSchema = z.object({
  privacy: z.enum(['private', 'unlisted', 'public']).default('unlisted'),
  confirmRepublish: z.boolean().default(false),
});

export function safeFileName(name: string): string {
  return name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'file';
}
