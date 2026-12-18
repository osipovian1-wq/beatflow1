// Реальная проверка генерации видео: node --experimental-strip-types scripts/test-ffmpeg.mjs
// Нужны только ffmpeg и ffprobe в PATH. Тестовые аудио и обложки создаются самим ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  renderTikTok, probe, wrapTitle, findFont, DEFAULT_TIKTOK_SETTINGS,
} from '../lib/tiktok-video.ts';

const dir = join(process.env.TEST_DIR || tmpdir(), 'beatflow-test');
mkdirSync(dir, { recursive: true });
const ff = (...a) => execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-loglevel', 'error', ...a]);

const longAudio = join(dir, 'long.wav');
const shortAudio = join(dir, 'short.wav');
const squareCover = join(dir, 'square.png');
const wideCover = join(dir, 'wide.jpg');
ff('-f', 'lavfi', '-i', 'sine=frequency=220:duration=60', longAudio);
ff('-f', 'lavfi', '-i', 'sine=frequency=330:duration=12', shortAudio);
ff('-f', 'lavfi', '-i', 'testsrc2=size=1000x1000:rate=1', '-frames:v', '1', squareCover);
ff('-f', 'lavfi', '-i', 'testsrc2=size=1600x900:rate=1', '-frames:v', '1', wideCover);

const font = findFont();
console.log('Шрифт:', font);
const textFile = join(dir, 'title.txt');
writeFileSync(textFile, wrapTitle('Тёмная ночь — dark trap beat 140 BPM'), 'utf8');

const cases = [
  { name: 'long-square', audio: longAudio, cover: squareCover, expect: 35, s: {} },
  { name: 'long-wide-slide', audio: longAudio, cover: wideCover, expect: 35, s: { fitMode: 'blur', textAnimation: 'slide_up', textPosition: 'center', effect: 'pan' } },
  { name: 'long-wide-stretch', audio: longAudio, cover: wideCover, expect: 35, s: { fitMode: 'stretch', showText: false, effect: 'none' } },
  { name: 'short-native', audio: shortAudio, cover: squareCover, expect: 12, s: { effect: 'zoom_out' } },
  { name: 'short-padded', audio: shortAudio, cover: squareCover, expect: 35, s: { shortAudio: 'pad_silence', showText: false } },
];

let failed = 0;
for (const c of cases) {
  const out = join(dir, `${c.name}.mp4`);
  const aDur = (await probe(c.audio)).duration;
  const t0 = Date.now();
  await renderTikTok({
    coverPath: c.cover, audioPath: c.audio, outPath: out, audioDuration: aDur,
    settings: { ...DEFAULT_TIKTOK_SETTINGS, ...c.s }, textFile, fontPath: font,
  });
  const p = await probe(out);
  const ok = p.width === 1080 && p.height === 1920 && p.hasAudio && Math.abs(p.duration - c.expect) < 0.25;
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.name}: ${p.width}x${p.height}, ${p.duration.toFixed(2)}s (ожидали ${c.expect}), аудио=${p.hasAudio}, ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${out}`);
}
process.exit(failed ? 1 : 0);
