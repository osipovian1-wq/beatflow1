// Быстрая проверка FFmpeg-конвейера: 2 секунды, без анимации и текста.
// Запуск: node --experimental-strip-types scripts/test-ffmpeg-smoke.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { renderTikTok, probe, DEFAULT_TIKTOK_SETTINGS } from '../lib/tiktok-video.ts';

const dir = join(process.env.TEST_DIR || tmpdir(), 'beatflow-smoke');
mkdirSync(dir, { recursive: true });
const ff = (...args) => execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const audio = join(dir, 'smoke.wav');
const cover = join(dir, 'cover.png');
const output = join(dir, 'smoke.mp4');
ff('-f', 'lavfi', '-i', 'sine=frequency=220:duration=2', audio);
ff('-f', 'lavfi', '-i', 'color=c=0x302050:s=640x640:d=1', '-frames:v', '1', cover);
const settings = { ...DEFAULT_TIKTOK_SETTINGS, showText: false, effect: 'none', fadeOut: false };
await renderTikTok({ coverPath: cover, audioPath: audio, outPath: output, audioDuration: 2, settings });
const result = await probe(output);
if (result.width !== 1080 || result.height !== 1920 || !result.hasAudio || Math.abs(result.duration - 2) > 0.25) {
  throw new Error(`FFmpeg smoke test failed: ${JSON.stringify(result)}`);
}
console.log(`FFmpeg smoke test OK: ${result.width}x${result.height}, ${result.duration.toFixed(2)}s, audio=${result.hasAudio}`);
