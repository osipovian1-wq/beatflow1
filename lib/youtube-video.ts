// Горизонтальное видео для YouTube: обложка целиком на размытом фоне 1920x1080 + полный аудиотрек.
// YouTube не принимает чистое аудио, поэтому статичная картинка + звук — стандартный способ для битов.
import { run } from '@/lib/tiktok-video';

export async function renderYouTubeVideo(
  coverPath: string,
  audioPath: string,
  outPath: string,
  onProgress?: (seconds: number) => void,
) {
  const W = 1920;
  const H = 1080;
  const filter = [
    `[0:v]split=2[b][f]`,
    `[b]scale=${W / 2}:${H / 2}:force_original_aspect_ratio=increase,crop=${W / 2}:${H / 2},boxblur=20:2,eq=brightness=-0.10,scale=${W}:${H}[bg]`,
    `[f]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,setsar=1,format=yuv420p[v]`,
  ].join(';');
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-filter_threads', '1', '-filter_complex_threads', '1',
    '-progress', 'pipe:1', '-nostats',
    '-loop', '1', '-framerate', '2', '-i', coverPath,
    '-i', audioPath,
    '-filter_complex', filter,
    '-map', '[v]', '-map', '1:a:0',
    '-c:v', 'libx264', '-threads', '1',
    '-x264-params', 'threads=1:lookahead_threads=1:sync-lookahead=0:rc-lookahead=10:ref=1:bframes=2',
    '-preset', 'veryfast', '-tune', 'stillimage', '-crf', '20', '-r', '2',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
    '-shortest', '-movflags', '+faststart',
    outPath,
  ], onProgress);
}

/** Кадр 1920x1080 для миниатюры YouTube (JPEG до 2 МБ). */
export async function extractThumbnail(videoPath: string, outPath: string) {
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', videoPath, '-frames:v', '1', '-q:v', '3', outPath,
  ]);
}
