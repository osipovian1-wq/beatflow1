// Быстрая проверка FFmpeg-конвейера: 2 секунды, без анимации и текста.
// Запуск: node --experimental-strip-types scripts/test-ffmpeg-smoke.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { renderTikTok, probe, DEFAULT_TIKTOK_SETTINGS } from '../lib/tiktok-video.ts';
import { renderYouTubeVideo } from '../lib/youtube-video.ts';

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


const youtubeOutput = join(dir, 'youtube-smoke.mp4');
await renderYouTubeVideo(cover, audio, youtubeOutput);
const youtubeResult = await probe(youtubeOutput);
if (youtubeResult.width !== 1920 || youtubeResult.height !== 1080 ||
    !youtubeResult.hasAudio || Math.abs(youtubeResult.duration - 2) > 0.25) {
  throw new Error(`YouTube smoke test failed: ${JSON.stringify(youtubeResult)}`);
}
const samplePixel = (x, y) => execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-ss', '0.5', '-i', youtubeOutput,
  '-vf', `format=rgb24,crop=1:1:${x}:${y}`,
  '-frames:v', '1', '-an', '-f', 'rawvideo', 'pipe:1',
]);
const leftBorder = samplePixel(0, 540);
const coverCenter = samplePixel(960, 540);
if (leftBorder.length !== 3 || ![...leftBorder].every((channel) => channel <= 12)) {
  throw new Error(`YouTube black side border test failed: pixel=${[...leftBorder]}`);
}
if (coverCenter.length !== 3 || ![...coverCenter].some((channel) => channel > 20)) {
  throw new Error(`YouTube cover center test failed: pixel=${[...coverCenter]}`);
}
console.log(`YouTube smoke test OK: ${youtubeResult.width}x${youtubeResult.height}, centered cover and black side bars`);
