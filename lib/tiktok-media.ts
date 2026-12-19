import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSiteUrl } from '@/lib/site-url';

function signingKey() {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) throw new Error('TOKEN_ENCRYPTION_KEY не задан.');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY должен содержать 32 байта в base64.');
  return key;
}

function mediaBaseUrl() {
  const base = (process.env.TIKTOK_MEDIA_URL_BASE || (getSiteUrl() + '/api/tiktok/media')).replace(/\/$/, '');
  if (!base.startsWith('https://')) throw new Error('TikTok media URL должен использовать HTTPS.');
  return base;
}

function sign(postId: string, expires: number) {
  return createHmac('sha256', signingKey())
    .update(postId + '.' + String(expires))
    .digest('base64url');
}

export function createTikTokMediaUrl(postId: string) {
  const expires = Math.floor(Date.now() / 1000) + 55 * 60;
  const signature = sign(postId, expires);
  return mediaBaseUrl() + '/' + encodeURIComponent(postId) +
    '?expires=' + expires + '&sig=' + encodeURIComponent(signature);
}

export function verifyTikTokMediaRequest(postId: string, expiresRaw: string | null, signature: string | null) {
  if (!expiresRaw || !signature || !/^\d+$/.test(expiresRaw)) return false;
  const expires = Number(expiresRaw);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expires) || expires < now || expires > now + 60 * 60) return false;
  const expected = Buffer.from(sign(postId, expires));
  const received = Buffer.from(signature);
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

export function getTikTokVerificationFile(filename: string) {
  const expectedName = process.env.TIKTOK_URL_VERIFICATION_FILENAME;
  const content = process.env.TIKTOK_URL_VERIFICATION_CONTENT;
  if (!expectedName || !content || filename !== expectedName || filename.includes('/') || filename.includes('..')) {
    return null;
  }
  return content;
}
