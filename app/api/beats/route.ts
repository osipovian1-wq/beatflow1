import { NextResponse, after } from 'next/server';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { currentUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createBeatSchema, safeFileName, sniffAudio, sniffImage } from '@/lib/validate';
import { logEvent } from '@/lib/history';
import { claimTikTok, runTikTokJob } from '@/lib/jobs';
import { normalizeSettings, probe } from '@/lib/tiktok-video';
import { maybeRunFreeTierCleanup } from '@/lib/free-tier';
import { MAX_AUDIO_BYTES, MAX_IMAGE_BYTES } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

const MAX_MINUTES = 20;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });

  const parsed = createBeatSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Неверные данные' }, { status: 400 });
  }
  const d = parsed.data;
  const uid = user.id;
  const admin = supabaseAdmin();

  // Нельзя привязать к релизу чужой пресет, даже если клиент подменит запрос вручную.
  if (d.preset_id) {
    const { data: preset } = await admin.from('presets').select('id').eq('id', d.preset_id).eq('user_id', uid).maybeSingle();
    if (!preset) return NextResponse.json({ error: 'Пресет не найден или недоступен' }, { status: 403 });
  }

  // Пользователь может ссылаться только на файлы из собственной папки.
  if (!d.audio.path.startsWith(`${uid}/`) || !d.cover.path.startsWith(`${uid}/`)) {
    return NextResponse.json({ error: 'Недопустимый путь к файлу' }, { status: 403 });
  }

  const dir = await mkdtemp(join(tmpdir(), 'bf-new-'));
  try {
    /* ── Проверка аудио ── */
    const a = await admin.storage.from('audio').download(d.audio.path);
    if (a.error || !a.data) return NextResponse.json({ error: 'Аудиофайл не найден в хранилище' }, { status: 400 });
    if (a.data.size > MAX_AUDIO_BYTES) {
      await admin.storage.from('audio').remove([d.audio.path]);
      return NextResponse.json({ error: 'Аудиофайл больше 200 МБ' }, { status: 400 });
    }
    const audioBuf = Buffer.from(await a.data.arrayBuffer());
    const kind = sniffAudio(audioBuf.subarray(0, 16));
    if (!kind) {
      await admin.storage.from('audio').remove([d.audio.path]);
      return NextResponse.json({ error: 'Файл не похож на MP3, WAV, FLAC или M4A' }, { status: 400 });
    }
    const audioTmp = join(dir, `a.${kind}`);
    await writeFile(audioTmp, audioBuf);
    const info = await probe(audioTmp).catch(() => null);
    if (!info || !info.hasAudio || info.duration <= 0) {
      await admin.storage.from('audio').remove([d.audio.path]);
      return NextResponse.json({ error: 'Не удалось прочитать аудиодорожку. Файл повреждён?' }, { status: 400 });
    }
    if (info.duration > MAX_MINUTES * 60) {
      await admin.storage.from('audio').remove([d.audio.path]);
      return NextResponse.json({ error: `Бит длиннее ${MAX_MINUTES} минут` }, { status: 400 });
    }

    /* ── Обложка: проверка, нормализация в JPEG ── */
    const c = await admin.storage.from('covers').download(d.cover.path);
    if (c.error || !c.data) return NextResponse.json({ error: 'Обложка не найдена в хранилище' }, { status: 400 });
    if (c.data.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'Обложка больше 15 МБ' }, { status: 400 });
    const coverBuf = Buffer.from(await c.data.arrayBuffer());
    if (!sniffImage(coverBuf.subarray(0, 16))) {
      if (!d.cover.from_preset) await admin.storage.from('covers').remove([d.cover.path]);
      return NextResponse.json({ error: 'Обложка должна быть PNG, JPG или WEBP' }, { status: 400 });
    }
    let jpeg: Buffer;
    try {
      jpeg = await sharp(coverBuf, { limitInputPixels: 40_000_000 })
        .rotate()
        .flatten({ background: '#000000' })
        .resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 94 })
        .toBuffer();
    } catch {
      return NextResponse.json({ error: 'Не удалось обработать изображение обложки' }, { status: 400 });
    }

    const beatId = crypto.randomUUID();
    const coverPath = `${uid}/${beatId}.jpg`;
    const up = await admin.storage.from('covers').upload(coverPath, jpeg, { contentType: 'image/jpeg' });
    if (up.error) return NextResponse.json({ error: `Не удалось сохранить обложку: ${up.error.message}` }, { status: 500 });
    // Свежезагруженный оригинал больше не нужен; файл пресета не трогаем.
    if (!d.cover.from_preset) await admin.storage.from('covers').remove([d.cover.path]);

    const settings = normalizeSettings(d.tiktok);
    const { error } = await admin.from('beats').insert({
      id: beatId,
      user_id: uid,
      preset_id: d.preset_id ?? null,
      title: d.title,
      description: d.description,
      bpm: d.bpm ?? null,
      musical_key: d.musical_key || null,
      genre: d.genre || null,
      tags: d.tags,
      social_links: Object.fromEntries(Object.entries(d.social_links).filter(([, v]) => v)),
      contact_info: d.contact_info,
      audio_path: d.audio.path,
      audio_name: safeFileName(d.audio.name),
      audio_size: a.data.size,
      audio_duration: info.duration,
      cover_path: coverPath,
      tt_settings: settings,
    } as never);
    if (error) {
      await admin.storage.from('covers').remove([coverPath]);
      return NextResponse.json({ error: `Не удалось сохранить бит: ${error.message}` }, { status: 500 });
    }

    await logEvent(uid, beatId, 'beat_uploaded', `Загружен файл «${d.audio.name}»`, { duration: info.duration, size: a.data.size });
    await logEvent(uid, beatId, 'beat_formatted', `Бит оформлен: «${d.title}»`);
    after(() => maybeRunFreeTierCleanup('create_beat'));

    if (d.autoTikTok && (await claimTikTok(beatId, uid, settings))) {
      after(() => runTikTokJob(beatId, uid));
    }
    return NextResponse.json({ id: beatId, duration: info.duration, autoTikTok: d.autoTikTok }, { status: 201 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
