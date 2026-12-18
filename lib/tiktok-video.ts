// Генерация вертикального TikTok-видео (1080x1920, MP4, до 35 с) через FFmpeg.
// Файл намеренно самодостаточен (без alias-импортов), чтобы его можно было запускать из scripts/test-ffmpeg.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

export const TIKTOK_WIDTH = 1080;
export const TIKTOK_HEIGHT = 1920;
export const TIKTOK_FPS = 30;

import { DEFAULT_TIKTOK_SETTINGS, TIKTOK_SECONDS, normalizeSettings } from './tiktok-settings.ts';
import type { TikTokSettings, TextPosition, TextAnimation, VideoEffect, ShortAudioMode } from './tiktok-settings.ts';
export { DEFAULT_TIKTOK_SETTINGS, TIKTOK_SECONDS, normalizeSettings };
export type { TikTokSettings, TextPosition, TextAnimation, VideoEffect, ShortAudioMode };

const FONT_CANDIDATES = [
  process.env.FONT_PATH,
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  'C:/Windows/Fonts/arialbd.ttf',
].filter(Boolean) as string[];

export function findFont(): string | null {
  return FONT_CANDIDATES.find((p) => existsSync(p)) ?? null;
}

/** Перенос названия по словам (~20 знаков в строке при кегле 72), максимум 3 строки. */
export function wrapTitle(title: string, maxChars = 20, maxLines = 3): string {
  const words = title.trim().replace(/\s+/g, ' ').split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const word = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    if (!cur) cur = word;
    else if ((cur + ' ' + word).length <= maxChars) cur += ' ' + word;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/.?$/, '…');
    return cut.join('\n');
  }
  return lines.join('\n');
}

export interface BuildArgsInput {
  coverPath: string; // PNG или JPEG
  audioPath: string;
  outPath: string;
  audioDuration: number; // секунды, из ffprobe
  settings: TikTokSettings;
  textFile?: string; // файл с уже обёрнутым названием (UTF-8)
  fontPath?: string | null;
}

export interface BuiltCommand {
  args: string[];
  /** Ожидаемая длительность итогового видео. */
  expectedDuration: number;
}

export function buildTikTokArgs(i: BuildArgsInput): BuiltCommand {
  const { settings: s } = i;
  const W = TIKTOK_WIDTH;
  const H = TIKTOK_HEIGHT;
  const fps = TIKTOK_FPS;

  const pad = s.shortAudio === 'pad_silence';
  const duration = pad ? TIKTOK_SECONDS : Math.min(TIKTOK_SECONDS, i.audioDuration);
  const frames = Math.max(1, Math.round(duration * fps));

  // 1) Подготовка кадра. stretch деформирует исходник, заполняя весь 9:16 кадр;
  // blur сохраняет пропорции исходника и заполняет свободное место размытым фоном.
  const chain: string[] = [];
  if (s.fitMode === 'stretch') {
    chain.push(`[0:v]scale=${W}:${H}:flags=lanczos,setsar=1[base]`);
  } else {
    chain.push(
      `[0:v]split=2[bgsrc][fgsrc]`,
      `[bgsrc]scale=${W / 2}:${H / 2}:force_original_aspect_ratio=increase,crop=${W / 2}:${H / 2},boxblur=24:2,eq=brightness=-0.10:saturation=1.15,scale=${W}:${H}[bg]`,
      `[fgsrc]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos[fg]`,
      `[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,setsar=1[base]`,
    );
  }

  // 2) Лёгкий визуальный эффект (zoompan на увеличенном кадре, чтобы не было дрожания).
  let last = 'base';
  if (s.effect !== 'none') {
    let z: string;
    let x = `iw/2-(iw/zoom/2)`;
    const y = `ih/2-(ih/zoom/2)`;
    if (s.effect === 'zoom_in') z = `1+0.10*on/${frames}`;
    else if (s.effect === 'zoom_out') z = `1.10-0.10*on/${frames}`;
    else {
      z = `1.08`;
      x = `(iw-iw/zoom)*on/${frames}`;
    }
    chain.push(
      `[${last}]scale=${W * 1.1}:${H * 1.1}:flags=bicubic,zoompan=z='${z}':x='${x}':y='${y}':d=1:s=${W}x${H}:fps=${fps}[fx]`,
    );
    last = 'fx';
  }

  // 3) Название поверх изображения.
  const canText = s.showText && i.textFile && i.fontPath;
  if (canText) {
    const base =
      s.textPosition === 'top' ? `h*0.10` : s.textPosition === 'center' ? `(h-text_h)/2` : `h*0.82-text_h`;
    const p = `min(1,max(0,(t-0.4)/0.8))`; // прогресс анимации появления 0..1
    const ease = `(1-pow(1-${p},3))`;
    const yExpr = s.textAnimation === 'slide_up' ? `${base}+70*(1-${ease})` : base;
    const alpha = s.textAnimation === 'none' ? `1` : s.textAnimation === 'fade' ? `${p}` : `${ease}`;
    const esc = (v: string) => v.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
    chain.push(
      `[${last}]drawtext=fontfile='${esc(i.fontPath!)}':textfile='${esc(i.textFile!)}':fontsize=72:fontcolor=white:` +
        `line_spacing=14:text_align=center:borderw=3:bordercolor=black@0.55:shadowx=3:shadowy=4:shadowcolor=black@0.5:` +
        `x=(w-text_w)/2:y='${yExpr}':alpha='${alpha}'[txt]`,
    );
    last = 'txt';
  }
  chain.push(`[${last}]format=yuv420p[v]`);

  // 4) Аудио: первые 35 секунд (или тишина-добивка только по явному разрешению).
  const af: string[] = [];
  if (pad) af.push(`apad=whole_dur=${TIKTOK_SECONDS}`);
  const trimmed = i.audioDuration > TIKTOK_SECONDS;
  if (s.fadeOut && (trimmed || pad)) {
    const fadeStart = Math.max(0, duration - 0.4).toFixed(2);
    af.push(`afade=t=out:st=${fadeStart}:d=0.4`);
  }
  const audioFilter = af.length ? af.join(',') : 'anull';
  chain.push(`[1:a]${audioFilter}[a]`);

  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-filter_threads', '1',
    '-filter_complex_threads', '1',
    '-progress', 'pipe:1',
    '-nostats',
    '-loop', '1',
    '-framerate', String(fps),
    '-i', i.coverPath,
    '-i', i.audioPath,
    '-filter_complex', chain.join(';'),
    '-map', '[v]',
    '-map', '[a]',
    '-t', duration.toFixed(3),
    '-r', String(fps),
    '-c:v', 'libx264',
    '-threads', '1',
    '-x264-params', 'threads=1:lookahead_threads=1:sync-lookahead=0:rc-lookahead=10:ref=1:bframes=2',
    '-preset', 'veryfast',
    '-crf', '20',
    '-profile:v', 'high',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-movflags', '+faststart',
    i.outPath,
  ];
  return { args, expectedDuration: duration };
}

export function run(bin: string, args: string[], onProgress?: (seconds: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d: Buffer) => {
      const t = d.toString();
      out += t;
      if (onProgress) {
        const m = [...t.matchAll(/out_time_us=(\d+)/g)].pop();
        if (m) onProgress(Number(m[1]) / 1e6);
      }
    });
    p.stderr.on('data', (d: Buffer) => (err += d.toString()));
    p.on('error', (e) => reject(new Error(`Не удалось запустить ${bin}: ${e.message}`)));
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${bin} завершился с кодом ${code}: ${err.trim().slice(-800)}`)),
    );
  });
}

export interface MediaProbe {
  duration: number;
  hasAudio: boolean;
  width?: number;
  height?: number;
  codec?: string;
}

export async function probe(path: string): Promise<MediaProbe> {
  const bin = process.env.FFPROBE_PATH || 'ffprobe';
  const out = await run(bin, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path]);
  const j = JSON.parse(out);
  const streams = (j.streams ?? []) as Array<Record<string, unknown>>;
  const a = streams.find((x) => x.codec_type === 'audio');
  const v = streams.find((x) => x.codec_type === 'video');
  return {
    duration: Number(j.format?.duration ?? a?.duration ?? 0),
    hasAudio: Boolean(a),
    width: v ? Number(v.width) : undefined,
    height: v ? Number(v.height) : undefined,
    codec: (a?.codec_name as string) ?? (v?.codec_name as string),
  };
}

export async function renderTikTok(
  input: BuildArgsInput,
  onProgress?: (fraction: number) => void,
): Promise<BuiltCommand> {
  const built = buildTikTokArgs(input);
  const bin = process.env.FFMPEG_PATH || 'ffmpeg';
  await run(bin, built.args, onProgress ? (sec) => onProgress(Math.min(1, sec / built.expectedDuration)) : undefined);
  return built;
}
