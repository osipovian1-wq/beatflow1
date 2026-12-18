'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, FileAudio, ImagePlus, Loader2, Pause, Play, Replace, Save, Trash2, UploadCloud } from 'lucide-react';
import clsx from 'clsx';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { Alert, Modal } from '@/components/ui';
import { EMPTY_META, MetaFields, metaToPayload, type Meta } from '@/components/MetaFields';
import { TikTokSettingsForm } from '@/components/TikTokSettingsForm';
import { DEFAULT_TIKTOK_SETTINGS, type TikTokSettings } from '@/lib/tiktok-settings';
import { AUDIO_EXT, IMAGE_EXT, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, type Preset } from '@/lib/types';
import { extOf, formatBytes, formatDuration } from '@/lib/format';

interface Props {
  userId: string;
  presets: Preset[];
  presetCovers: Record<string, string>;
}

interface Cover {
  file?: File;
  previewUrl: string;
  presetPath?: string; // если обложка взята из пресета
}

const STEPS = ['Файл', 'Оформление', 'Проверка'];

export function UploadWizard({ userId, presets, presetCovers }: Props) {
  const router = useRouter();
  const sb = useMemo(() => supabaseBrowser(), []);

  const [step, setStep] = useState(0);
  const [audio, setAudio] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [cover, setCover] = useState<Cover | null>(null);
  const [meta, setMeta] = useState<Meta>(EMPTY_META);
  const [presetId, setPresetId] = useState<string | null>(null);
  const [tiktok, setTiktok] = useState<TikTokSettings>(DEFAULT_TIKTOK_SETTINGS);
  const [createTikTok, setCreateTikTok] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [presetModal, setPresetModal] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetSaved, setPresetSaved] = useState<string | null>(null);

  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);
  useEffect(() => () => { if (cover?.file) URL.revokeObjectURL(cover.previewUrl); }, [cover]);

  /* ───── Шаг 1: файл ───── */
  const acceptAudio = useCallback((f: File | undefined | null) => {
    if (!f) return;
    setError(null);
    const ext = extOf(f.name);
    if (!(AUDIO_EXT as readonly string[]).includes(ext)) return setError('Поддерживаются только MP3, WAV, FLAC и M4A.');
    if (f.size > MAX_AUDIO_BYTES) return setError(`Файл слишком большой (${formatBytes(f.size)}). Максимум — 200 МБ.`);
    if (f.size < 1024) return setError('Файл пустой или повреждён.');

    const url = URL.createObjectURL(f);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (!isFinite(probe.duration) || probe.duration <= 0) {
        URL.revokeObjectURL(url);
        return setError('Не удалось прочитать аудио. Файл повреждён или формат не поддерживается браузером.');
      }
      setAudioUrl(url);
      setAudio(f);
      setDuration(probe.duration);
      setStep(1); // следующий этап открывается автоматически
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Не удалось прочитать аудио. Файл повреждён или формат не поддерживается браузером.');
    };
    probe.src = url;
  }, []);

  function removeAudio() {
    setAudio(null); setAudioUrl(null); setDuration(null); setStep(0);
  }

  /* ───── Шаг 2: оформление ───── */
  function acceptCover(f: File | undefined | null) {
    if (!f) return;
    setError(null);
    const ext = extOf(f.name);
    if (!(IMAGE_EXT as readonly string[]).includes(ext)) return setError('Обложка должна быть PNG, JPG или WEBP.');
    if (f.size > MAX_IMAGE_BYTES) return setError('Обложка больше 15 МБ.');
    setCover({ file: f, previewUrl: URL.createObjectURL(f) });
  }

  function applyPreset(id: string) {
    if (!id) { setPresetId(null); return; }
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    setPresetId(p.id);
    setMeta({
      title: p.title_template, description: p.description, bpm: p.bpm ? String(p.bpm) : '',
      musical_key: p.musical_key ?? '', genre: p.genre ?? '', tags: p.tags,
      social_links: p.social_links, contact_info: p.contact_info,
    });
    if (p.cover_path && presetCovers[p.cover_path]) {
      setCover({ previewUrl: presetCovers[p.cover_path], presetPath: p.cover_path });
    }
  }

  function validateDetails(): string | null {
    if (!meta.title.trim()) return 'Укажите название бита.';
    if (!cover) return 'Добавьте обложку.';
    if (!meta.description.trim()) return 'Добавьте описание.';
    return null;
  }

  async function savePreset() {
    if (!presetName.trim()) return;
    if (!cover) return setError('Сначала выберите обложку — она сохраняется в пресете.');
    setBusy('preset'); setError(null);
    try {
      let coverPath: string | null = null;
      const base = `${userId}/preset-${crypto.randomUUID()}`;
      if (cover.file) {
        coverPath = `${base}.${extOf(cover.file.name)}`;
        const up = await sb.storage.from('covers').upload(coverPath, cover.file, { contentType: cover.file.type || undefined });
        if (up.error) throw up.error;
      } else if (cover.presetPath) {
        coverPath = `${base}.${extOf(cover.presetPath)}`;
        const cp = await sb.storage.from('covers').copy(cover.presetPath, coverPath);
        if (cp.error) throw cp.error;
      }
      const p = metaToPayload(meta);
      const { data, error } = await sb.from('presets').insert({
        user_id: userId, name: presetName.trim(), title_template: p.title, description: p.description, cover_path: coverPath,
        bpm: p.bpm, musical_key: p.musical_key, genre: p.genre, tags: p.tags, social_links: p.social_links, contact_info: p.contact_info,
      }).select('id').single();
      if (error) throw error;
      setPresetSaved(`Пресет «${presetName.trim()}» сохранён`);
      setPresetId(data.id);
      setPresetModal(false); setPresetName('');
    } catch (e) {
      setError(`Не удалось сохранить пресет: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  /* ───── Шаг 3: публикация данных и запуск обработки ───── */
  async function submit() {
    if (createTikTok === null) { setError('Выберите, создавать ли TikTok-видео.'); setStep(2); return; }
    const v = validateDetails();
    if (v) { setError(v); setStep(1); return; }
    if (!audio || !cover) return;
    setError(null);
    const uploaded: Array<['audio' | 'covers', string]> = [];
    try {
      setBusy('Загружаем аудио…');
      const audioPath = `${userId}/${crypto.randomUUID()}.${extOf(audio.name)}`;
      const a = await sb.storage.from('audio').upload(audioPath, audio, { contentType: audio.type || undefined });
      if (a.error) throw new Error(`Аудио: ${a.error.message}`);
      uploaded.push(['audio', audioPath]);

      let coverPath: string;
      if (cover.file) {
        setBusy('Загружаем обложку…');
        coverPath = `${userId}/${crypto.randomUUID()}.${extOf(cover.file.name)}`;
        const c = await sb.storage.from('covers').upload(coverPath, cover.file, { contentType: cover.file.type || undefined });
        if (c.error) throw new Error(`Обложка: ${c.error.message}`);
        uploaded.push(['covers', coverPath]);
      } else {
        coverPath = cover.presetPath!;
      }

      setBusy(createTikTok ? 'Проверяем файлы и запускаем создание видео…' : 'Проверяем файлы и сохраняем релиз…');
      const res = await fetch('/api/beats', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...metaToPayload(meta),
          preset_id: presetId,
          audio: { path: audioPath, name: audio.name, size: audio.size },
          cover: { path: coverPath, from_preset: !cover.file },
          tiktok,
          autoTikTok: createTikTok,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `Ошибка сервера (${res.status})`);
      router.push(`/releases/${json.id}?new=1&tt=${createTikTok ? '1' : '0'}`);
    } catch (e) {
      // Не оставляем «осиротевшие» файлы после неудачи.
      await Promise.all(uploaded.map(([b, p]) => sb.storage.from(b).remove([p]).catch(() => null)));
      setError((e as Error).message);
      setBusy(null);
    }
  }

  const coverOk = !!cover;

  return (
    <div className="mx-auto max-w-3xl">
      {/* Индикатор шагов */}
      <ol className="mb-6 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-medium transition',
              i < step ? 'border-accent bg-accent text-white' : i === step ? 'border-accent text-white shadow-glow' : 'border-line text-zinc-500')}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={clsx('hidden text-sm sm:inline', i <= step ? 'text-white' : 'text-zinc-500')}>{s}</span>
            {i < STEPS.length - 1 && <span className={clsx('h-px flex-1', i < step ? 'bg-accent' : 'bg-line')} />}
          </li>
        ))}
      </ol>

      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
          {step === 0 && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); acceptAudio(e.dataTransfer.files[0]); }}
              className={clsx('card flex flex-col items-center gap-4 border-2 border-dashed px-6 py-16 text-center transition',
                dragging ? 'border-accent bg-accent/10' : 'border-line')}
            >
              <motion.div animate={{ y: dragging ? -6 : 0 }} className="grid h-16 w-16 place-items-center rounded-2xl bg-accent/15 text-accent-soft">
                <UploadCloud className="h-8 w-8" />
              </motion.div>
              <div>
                <div className="text-lg font-medium text-white">Перетащите бит сюда</div>
                <div className="mt-1 text-sm text-zinc-400">MP3, WAV, FLAC или M4A · до 200 МБ</div>
              </div>
              <button className="btn-primary" onClick={() => audioInput.current?.click()}>Выбрать файл</button>
              <input ref={audioInput} type="file" hidden accept=".mp3,.wav,.flac,.m4a,audio/*" onChange={(e) => { acceptAudio(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          )}

          {step >= 1 && audio && audioUrl && (
            <AudioCard file={audio} url={audioUrl} duration={duration} onRemove={removeAudio} onReplace={() => audioInput.current?.click()} />
          )}
          {step >= 1 && (
            <input ref={audioInput} type="file" hidden accept=".mp3,.wav,.flac,.m4a,audio/*" onChange={(e) => { acceptAudio(e.target.files?.[0]); e.target.value = ''; }} />
          )}

          {step === 1 && (
            <div className="mt-5 space-y-6">
              {/* Пресеты */}
              <div className="card p-4 sm:p-5">
                <label className="label" htmlFor="preset">Пресет</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select id="preset" className="input" value={presetId ?? ''} onChange={(e) => applyPreset(e.target.value)}>
                    <option value="">Заполнить вручную</option>
                    {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <button type="button" className="btn-ghost shrink-0" onClick={() => { setPresetName(''); setPresetModal(true); }}>
                    <Save className="h-4 w-4" /> Сохранить как пресет
                  </button>
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  Поля, подставленные из пресета, можно менять — изменения касаются только этого бита, сам пресет не меняется.
                </p>
                {presetSaved && <div className="mt-2 text-sm text-emerald-300">{presetSaved}</div>}
              </div>

              {/* Обложка */}
              <div className="card p-4 sm:p-5">
                <div className="label">Обложка (Cover Art) <span className="text-accent-soft">*</span></div>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => coverInput.current?.click()}
                    className={clsx('relative grid h-32 w-32 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed transition hover:border-accent',
                      coverOk ? 'border-transparent' : 'border-line')}>
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover.previewUrl} alt="Обложка" className="h-full w-full object-cover" />
                    ) : (
                      <ImagePlus className="h-7 w-7 text-zinc-500" />
                    )}
                  </button>
                  <div className="text-sm text-zinc-400">
                    <div>PNG, JPG или WEBP, до 15 МБ. Лучше квадрат от 1400×1400.</div>
                    <button type="button" className="btn-ghost mt-3" onClick={() => coverInput.current?.click()}>
                      {cover ? 'Заменить' : 'Выбрать изображение'}
                    </button>
                  </div>
                </div>
                <input ref={coverInput} type="file" hidden accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" onChange={(e) => { acceptCover(e.target.files?.[0]); e.target.value = ''; }} />
              </div>

              <div className="card p-4 sm:p-5">
                <MetaFields value={meta} onChange={setMeta} />
              </div>

              <div className="flex justify-between">
                <button className="btn-ghost" onClick={() => setStep(0)}><ArrowLeft className="h-4 w-4" /> Назад</button>
                <button className="btn-primary" onClick={() => { const v = validateDetails(); if (v) setError(v); else { setError(null); setStep(2); } }}>
                  Продолжить <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mt-5 space-y-6">
              <div className="card flex gap-4 p-4 sm:p-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover && <img src={cover.previewUrl} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold text-white">{meta.title}</div>
                  <div className="mt-1 line-clamp-2 text-sm text-zinc-400">{meta.description}</div>
                  <div className="mt-2 text-xs text-zinc-500">
                    {[meta.bpm && `${meta.bpm} BPM`, meta.musical_key, meta.genre].filter(Boolean).join(' · ') || 'Без дополнительных параметров'}
                  </div>
                </div>
              </div>

              <div className="card p-4 sm:p-5">
                <h3 className="mb-1 text-base font-semibold text-white">TikTok-видео 9:16</h3>
                <p className="mb-4 text-sm text-zinc-400">
                  1080×1920, MP4, до 35 секунд. Если бит короче, можно оставить исходную длину или добавить тишину до 35 секунд. Видео создаётся на сервере через FFmpeg.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setCreateTikTok(true)}
                    className={clsx(
                      'rounded-2xl border p-4 text-left transition',
                      createTikTok === true ? 'border-accent bg-accent/10 shadow-glow' : 'border-line hover:border-accent/60',
                    )}
                  >
                    <div className="text-sm font-medium text-white">Да, создать TikTok-видео</div>
                    <div className="mt-1 text-xs text-zinc-400">Видео начнёт рендериться сразу после сохранения релиза.</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateTikTok(false)}
                    className={clsx(
                      'rounded-2xl border p-4 text-left transition',
                      createTikTok === false ? 'border-accent bg-accent/10 shadow-glow' : 'border-line hover:border-accent/60',
                    )}
                  >
                    <div className="text-sm font-medium text-white">Нет, пока не делать</div>
                    <div className="mt-1 text-xs text-zinc-400">Сохранить релиз без видео. Его можно будет создать позже в карточке релиза.</div>
                  </button>
                </div>

                {createTikTok === true ? (
                  <div className="mt-4">
                    <TikTokSettingsForm value={tiktok} onChange={setTiktok} audioDuration={duration} />
                  </div>
                ) : createTikTok === false ? (
                  <div className="mt-4 rounded-xl border border-line bg-surface2 p-4 text-sm text-zinc-400">
                    TikTok-видео не будет создано автоматически. После сохранения релиза вы сможете вернуться и запустить рендер вручную.
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-200">
                    Выберите один из вариантов выше, чтобы продолжить.
                  </div>
                )}
              </div>

              <Alert tone="blue">
                {createTikTok === null
                  ? 'Сначала ответьте, создавать ли TikTok-видео.'
                  : `После нажатия «Создать релиз» бит сохранится, а ${createTikTok ? 'рендер TikTok-видео запустится автоматически.' : 'TikTok-видео пока не будет создаваться.'}`} На следующей странице вы сможете
                опубликовать бит на YouTube через API или подготовить материалы для TuneToTube.
              </Alert>

              <div className="flex justify-between">
                <button className="btn-ghost" disabled={!!busy} onClick={() => setStep(1)}><ArrowLeft className="h-4 w-4" /> Назад</button>
                <button className="btn-primary" disabled={!!busy || createTikTok === null} onClick={submit}>
                  {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {busy}</> : <>Создать релиз <ArrowRight className="h-4 w-4" /></>}
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Modal open={presetModal} onClose={() => setPresetModal(false)} title="Сохранить как пресет">
        <p className="mb-3 text-sm text-zinc-400">Сохранятся название-шаблон, описание, обложка, теги, ссылки и остальные поля.</p>
        <label className="label" htmlFor="pname">Название пресета</label>
        <input id="pname" className="input" autoFocus value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="Например: Dark Trap" maxLength={60}
          onKeyDown={(e) => e.key === 'Enter' && savePreset()} />
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setPresetModal(false)}>Отмена</button>
          <button className="btn-primary" disabled={!presetName.trim() || busy === 'preset'} onClick={savePreset}>
            {busy === 'preset' && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить
          </button>
        </div>
      </Modal>
    </div>
  );
}

function AudioCard({ file, url, duration, onRemove, onReplace }: {
  file: File; url: string; duration: number | null; onRemove: () => void; onReplace: () => void;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);

  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button type="button" aria-label={playing ? 'Пауза' : 'Играть'}
          onClick={() => (playing ? ref.current?.pause() : ref.current?.play())}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-indigo-500 text-white shadow-glow">
          {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-medium text-white"><FileAudio className="h-4 w-4 shrink-0 text-accent-soft" /><span className="truncate">{file.name}</span></div>
          <div className="text-xs text-zinc-500">{formatDuration(duration)} · {formatBytes(file.size)} · {extOf(file.name).toUpperCase()}</div>
          <input type="range" min={0} max={duration ?? 0} step={0.1} value={t} aria-label="Позиция"
            onChange={(e) => { const v = Number(e.target.value); setT(v); if (ref.current) ref.current.currentTime = v; }}
            className="mt-1.5 h-1 w-full cursor-pointer accent-violet-500" />
        </div>
      </div>
      <div className="flex gap-2">
        <button className="btn-ghost px-3" onClick={onReplace}><Replace className="h-4 w-4" /> Заменить</button>
        <button className="btn-danger px-3" onClick={onRemove} aria-label="Удалить файл"><Trash2 className="h-4 w-4" /></button>
      </div>
      <audio ref={ref} src={url} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />
    </div>
  );
}
