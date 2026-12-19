import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST() {
  return NextResponse.json(
    { error: 'Прямая публикация в TikTok отключена в BeatFlow. Скачайте готовое MP4-видео и загрузите его в TikTok вручную.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  );
}
