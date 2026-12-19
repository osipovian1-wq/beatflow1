import 'server-only';

import { open, mkdtemp, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { encrypt, decrypt } from '@/lib/crypto';
import { getSiteUrl } from '@/lib/site-url';

const API = 'https://open.tiktokapis.com';
const TOKEN_URL = API + '/v2/oauth/token/';
const AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/';
export const TIKTOK_SCOPES = ['user.info.basic', 'video.publish'] as const;

export function buildTikTokAuthUrl(state: string) {
  const { clientKey } = credentials();
  const url = new URL(AUTH_URL);
  url.searchParams.set('client_key', clientKey);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', TIKTOK_SCOPES.join(','));
  url.searchParams.set('redirect_uri', tiktokRedirectUri());
  url.searchParams.set('state', state);
  return url.toString();
}

type TikTokAccountRow = {
  user_id: string;
  open_id: string;
  display_name: string | null;
  avatar_url: string | null;
  access_token_enc: string;
  refresh_token_enc: string;
  scope: string;
  access_expires_at: string;
  refresh_expires_at: string;
  connected_at: string;
};

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  open_id: string;
  scope: string;
  token_type?: string;
};

type ApiError = { code?: string; message?: string; log_id?: string };
type TikTokEnvelope<T> = { data?: T; error?: ApiError };

export type TikTokCreatorInfo = {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
  can_post?: boolean;
};

function credentials() {
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!clientKey || !clientSecret) {
    throw new Error('На сервере не заданы TIKTOK_CLIENT_KEY и TIKTOK_CLIENT_SECRET.');
  }
  return { clientKey, clientSecret };
}

export function tiktokRedirectUri() {
  return getSiteUrl() + '/api/tiktok/callback';
}

function readEnvelope<T>(payload: TikTokEnvelope<T>, responseStatus: number): T {
  const error = payload.error;
  if (!responseStatus.toString().startsWith('2')) {
    throw new Error(error?.message || 'TikTok API вернул HTTP ' + responseStatus);
  }
  if (error && error.code && error.code !== 'ok') {
    throw new Error(error.message || 'TikTok API: ' + error.code);
  }
  if (!payload.data) throw new Error('TikTok API вернул пустой ответ.');
  return payload.data;
}

async function tokenRequest(form: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body: form,
    cache: 'no-store',
  });
  const payload = await response.json() as TokenResponse & { data?: TokenResponse; error?: string; error_description?: string };
  if (!response.ok || payload.error) {
    throw new Error(payload.error_description || payload.error || 'Не удалось получить токен TikTok.');
  }
  const data = payload.data ?? payload;
  if (!data.access_token || !data.refresh_token || !data.open_id) {
    throw new Error('TikTok не вернул полный набор токенов.');
  }
  return data;
}

async function apiRequest<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json; charset=UTF-8',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  });
  const payload = await response.json() as TikTokEnvelope<T>;
  return readEnvelope(payload, response.status);
}

async function getUserProfile(accessToken: string) {
  const response = await fetch(API + '/v2/user/info/?fields=open_id,display_name,avatar_url', {
    headers: { Authorization: 'Bearer ' + accessToken },
    cache: 'no-store',
  });
  const payload = await response.json() as TikTokEnvelope<{ user?: { open_id?: string; display_name?: string; avatar_url?: string } }>;
  const data = readEnvelope(payload, response.status);
  if (!data.user?.open_id) throw new Error('Не удалось получить профиль TikTok.');
  return data.user;
}

export async function exchangeTikTokCode(userId: string, code: string) {
  const { clientKey, clientSecret } = credentials();
  const form = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: tiktokRedirectUri(),
  });
  const token = await tokenRequest(form);
  const scopes = token.scope.split(/[ ,]+/).map((item) => item.trim()).filter(Boolean);
  if (!scopes.includes('video.publish')) {
    throw new Error('TikTok не выдал разрешение video.publish. Проверьте доступные разрешения приложения и повторите подключение.');
  }
  const profile = await getUserProfile(token.access_token);
  if (profile.open_id !== token.open_id) {
    throw new Error('TikTok вернул несовпадающие идентификаторы аккаунта.');
  }

  const now = Date.now();
  const row = {
    user_id: userId,
    open_id: token.open_id,
    display_name: profile.display_name ?? null,
    avatar_url: profile.avatar_url ?? null,
    access_token_enc: encrypt(token.access_token),
    refresh_token_enc: encrypt(token.refresh_token),
    scope: token.scope,
    access_expires_at: new Date(now + token.expires_in * 1000).toISOString(),
    refresh_expires_at: new Date(now + token.refresh_expires_in * 1000).toISOString(),
    connected_at: new Date().toISOString(),
  };
  const { error } = await supabaseAdmin().from('tiktok_accounts').upsert(row as never);
  if (error) throw new Error(error.message);
  return { displayName: row.display_name ?? 'TikTok', avatarUrl: row.avatar_url };
}

export async function getTikTokAccountInfo(userId: string) {
  const { data, error } = await supabaseAdmin().from('tiktok_accounts')
    .select('open_id,display_name,avatar_url,scope,connected_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { open_id: string; display_name: string | null; avatar_url: string | null; scope: string; connected_at: string } | null;
}

async function accountRow(userId: string): Promise<TikTokAccountRow> {
  const { data, error } = await supabaseAdmin().from('tiktok_accounts')
    .select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('TikTok не подключён. Подключите аккаунт в настройках.');
  return data as unknown as TikTokAccountRow;
}

export async function getValidTikTokAccessToken(userId: string): Promise<string> {
  const row = await accountRow(userId);
  if (Date.parse(row.access_expires_at) > Date.now() + 5 * 60_000) {
    return decrypt(row.access_token_enc);
  }
  if (Date.parse(row.refresh_expires_at) <= Date.now() + 60_000) {
    throw new Error('Срок обновления TikTok-токена истёк. Отключите аккаунт и подключите его заново.');
  }

  const { clientKey, clientSecret } = credentials();
  const form = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: decrypt(row.refresh_token_enc),
  });
  const token = await tokenRequest(form);
  const now = Date.now();
  const { error } = await supabaseAdmin().from('tiktok_accounts').update({
    access_token_enc: encrypt(token.access_token),
    refresh_token_enc: encrypt(token.refresh_token),
    scope: token.scope || row.scope,
    access_expires_at: new Date(now + token.expires_in * 1000).toISOString(),
    refresh_expires_at: new Date(now + token.refresh_expires_in * 1000).toISOString(),
  } as never).eq('user_id', userId);
  if (error) throw new Error(error.message);
  return token.access_token;
}

export async function revokeTikTokAccount(userId: string) {
  await accountRow(userId);
  const { clientKey, clientSecret } = credentials();
  const accessToken = await getValidTikTokAccessToken(userId);
  const form = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    token: accessToken,
  });
  const response = await fetch(API + '/v2/oauth/revoke/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('TikTok не подтвердил отзыв доступа.');
  const { error } = await supabaseAdmin().from('tiktok_accounts').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getTikTokCreatorInfo(userId: string): Promise<TikTokCreatorInfo> {
  const token = await getValidTikTokAccessToken(userId);
  return apiRequest<TikTokCreatorInfo>('/v2/post/publish/creator_info/query/', token, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

function uploadPlan(videoSize: number) {
  if (!Number.isSafeInteger(videoSize) || videoSize <= 0) {
    throw new Error('Размер TikTok-видео некорректен.');
  }
  if (videoSize <= 64_000_000) {
    return { chunkSize: videoSize, totalChunkCount: 1 };
  }
  // Keep memory bounded (~10 MB per PUT) while respecting TikTok's
  // 5 MB minimum, 64 MB normal maximum, and final-chunk allowance.
  const totalChunkCount = Math.floor(videoSize / 10_000_000);
  if (totalChunkCount < 2 || totalChunkCount > 1000) {
    throw new Error('Размер видео не поддерживается для загрузки в TikTok.');
  }
  const chunkSize = Math.floor(videoSize / totalChunkCount);
  if (chunkSize < 5_000_000 || chunkSize > 64_000_000) {
    throw new Error('Не удалось подобрать допустимый размер частей для TikTok.');
  }
  return { chunkSize, totalChunkCount };
}

export async function initializeTikTokVideoPost(input: {
  userId: string;
  caption: string;
  privacyLevel: string;
  disableComment: boolean;
  disableDuet: boolean;
  disableStitch: boolean;
  brandContentToggle: boolean;
  brandOrganicToggle: boolean;
  videoSize: number;
}) {
  const token = await getValidTikTokAccessToken(input.userId);
  const plan = uploadPlan(input.videoSize);
  return apiRequest<{ publish_id: string; upload_url: string }>('/v2/post/publish/video/init/', token, {
    method: 'POST',
    body: JSON.stringify({
      post_info: {
        title: input.caption,
        privacy_level: input.privacyLevel,
        disable_comment: input.disableComment,
        disable_duet: input.disableDuet,
        disable_stitch: input.disableStitch,
        brand_content_toggle: input.brandContentToggle,
        brand_organic_toggle: input.brandOrganicToggle,
        video_cover_timestamp_ms: 1000,
      },
      source_info: {
        source: 'FILE_UPLOAD',
        video_size: input.videoSize,
        chunk_size: plan.chunkSize,
        total_chunk_count: plan.totalChunkCount,
      },
    }),
  });
}

export async function uploadTikTokVideoFile(uploadUrl: string, localPath: string, videoSize: number) {
  const plan = uploadPlan(videoSize);
  const file = await open(localPath, 'r');
  try {
    let start = 0;
    for (let index = 0; index < plan.totalChunkCount; index += 1) {
      const length = index === plan.totalChunkCount - 1
        ? videoSize - start
        : plan.chunkSize;
      if (length < 5_000_000 || length > 128_000_000) {
        throw new Error('Размер одной из частей TikTok-видео выходит за допустимые пределы.');
      }
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await file.read(buffer, 0, length, start);
      if (bytesRead !== length) throw new Error('Не удалось прочитать часть TikTok-видео.');
      const end = start + length - 1;
      const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(length),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + videoSize,
        },
        body: buffer,
        cache: 'no-store',
      });
      const expectedStatus = index === plan.totalChunkCount - 1 ? 201 : 206;
      if (response.status !== expectedStatus) {
        const body = await response.text().catch(() => '');
        throw new Error('TikTok отклонил часть видео (' + response.status + ', ожидался ' + expectedStatus + '): ' + body.slice(0, 300));
      }
      start = end + 1;
    }
    if (start !== videoSize) throw new Error('Не все байты TikTok-видео были отправлены.');
  } finally {
    await file.close();
  }
}

export async function downloadTikTokRender(storagePath: string) {
  const admin = supabaseAdmin();
  const { data, error } = await admin.storage.from('videos').createSignedUrl(storagePath, 600);
  if (error || !data?.signedUrl) throw new Error('Не удалось получить TikTok-видео из Storage.');
  const response = await fetch(data.signedUrl, { cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('Не удалось скачать TikTok-видео из Storage.');
  const directory = await mkdtemp(join(tmpdir(), 'beatflow-tiktok-'));
  const localPath = join(directory, 'video.mp4');
  try {
    await pipeline(
      Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
      createWriteStream(localPath),
    );
    return { directory, localPath };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export async function fetchTikTokPostStatus(userId: string, publishId: string) {
  const token = await getValidTikTokAccessToken(userId);
  return apiRequest<{
    status: string;
    fail_reason?: string;
    publicaly_available_post_id?: Array<string | number>;
  }>('/v2/post/publish/status/fetch/', token, {
    method: 'POST',
    body: JSON.stringify({ publish_id: publishId }),
  });
}

export async function downloadTikTokRender(storagePath: string) {
  const admin = supabaseAdmin();
  const { data, error } = await admin.storage.from('videos').createSignedUrl(storagePath, 600);
  if (error || !data?.signedUrl) throw new Error('Не удалось получить TikTok-видео из Storage.');
  const response = await fetch(data.signedUrl, { cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('Не удалось скачать TikTok-видео из Storage.');
  const directory = await mkdtemp(join(tmpdir(), 'beatflow-tiktok-'));
  const localPath = join(directory, 'video.mp4');
  try {
    await pipeline(
      Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
      createWriteStream(localPath),
    );
    return { directory, localPath };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export async function getTikTokPostStatusById(userId: string, publishId: string) {
  return fetchTikTokPostStatus(userId, publishId);
}

export async function deleteTikTokAccountLocally(userId: string) {
  const { error } = await supabaseAdmin().from('tiktok_accounts').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export type TikTokPostSummary = {
  id: string;
  publish_id: string | null;
  status: 'queued' | 'uploading' | 'processing' | 'published' | 'failed';
  caption: string;
  privacy_level: string;
  fail_reason: string | null;
  public_post_ids: string[];
  created_at: string;
  published_at: string | null;
};

export async function getLatestTikTokPost(userId: string, beatId: string): Promise<TikTokPostSummary | null> {
  const { data, error } = await supabaseAdmin().from('tiktok_posts')
    .select('id,publish_id,status,caption,privacy_level,fail_reason,public_post_ids,created_at,published_at')
    .eq('user_id', userId)
    .eq('beat_id', beatId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as TikTokPostSummary | null;
}

export async function getTikTokPostForUser(userId: string, postId: string) {
  const { data, error } = await supabaseAdmin().from('tiktok_posts')
    .select('*').eq('id', postId).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Record<string, unknown> | null;
}
