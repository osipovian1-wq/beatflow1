import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getTikTokVerificationFile, verifyTikTokMediaRequest } from '@/lib/tiktok-media';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ postId: string }> };

async function handleMedia(req: Request, { params }: RouteContext) {
  const { postId } = await params;

  // TikTok's Manage URL Properties flow verifies a text file under this same URL prefix.
  const verificationContent = getTikTokVerificationFile(postId);
  if (verificationContent !== null) {
    return new NextResponse(verificationContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const url = new URL(req.url);
  if (!verifyTikTokMediaRequest(postId, url.searchParams.get('expires'), url.searchParams.get('sig'))) {
    return new NextResponse('Invalid or expired media URL.', { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data: postData, error } = await admin.from('tiktok_posts')
    .select('video_path,status')
    .eq('id', postId)
    .maybeSingle();
  // This table is introduced by a migration; generated Supabase types may lag behind it.
  const post = postData as unknown as { video_path: string; status: string } | null;

  if (error) return new NextResponse('Media lookup failed.', { status: 500 });
  if (!post || !['uploading', 'processing'].includes(post.status)) {
    return new NextResponse('Media is not available.', { status: 404 });
  }

  const { data: signed, error: signedError } = await admin.storage.from('videos')
    .createSignedUrl(post.video_path, 3600);
  if (signedError || !signed?.signedUrl) {
    return new NextResponse('Video file is not available.', { status: 404 });
  }

  const range = req.headers.get('range');
  const upstream = await fetch(signed.signedUrl, {
    method: req.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: range ? { Range: range } : undefined,
    cache: 'no-store',
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new NextResponse('Storage could not serve the video.', { status: 502 });
  }

  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Cache-Control': 'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
  });
  for (const name of ['content-length', 'content-range', 'last-modified', 'etag']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(req.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export async function GET(req: Request, context: RouteContext) {
  return handleMedia(req, context);
}

export async function HEAD(req: Request, context: RouteContext) {
  return handleMedia(req, context);
}
