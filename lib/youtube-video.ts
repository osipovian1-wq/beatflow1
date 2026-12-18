// Горизонтальное видео для YouTube: обложка целиком на размытом фоне 1920x1080 + полный аудиотрек.
// YouTube не принимает чистое аудио, поэтому статичная картинка + звук — стандартный способ для битов.
import { run } from '@/lib/tiktok-video';

export async function renderYouTubeVideo(coverPath: string, audioPath: string, outPath: string) {
  const W = 1920;
  const H = 1080;
  const filter = [
    `[0:v]split=2[b][f]`,
    `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=40:6,eq=brightness=-0.10[bg]`,
    `[f]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,setsar=1,format=yuv420p[v]`,
  ].join(';');
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-loop', '1', '-framerate', '2', '-i', coverPath,
    '-i', audioPath,
    '-filter_complex', filter,
    '-map', '[v]', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage', '-crf', '20', '-r', '2',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
    '-shortest', '-movflags', '+faststart',
    outPath,
  ]);
}

/** Кадр 1920x1080 для миниатюры YouTube (JPEG до 2 МБ). */
export async function extractThumbnail(videoPath: string, outPath: string) {
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', videoPath, '-frames:v', '1', '-q:v', '3', outPath,
  ]);
}
