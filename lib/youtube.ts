import { getSiteUrl } from './site-url';
import 'server-only';
import { createReadStream } from 'node:fs';
import { google, type youtube_v3 } from 'googleapis';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { decrypt, encrypt } from '@/lib/crypto';
import type { Privacy } from '@/lib/types';

// youtube.upload — загрузка видео и обложки; youtube.readonly — название канала и статус обработки.
export const YT_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];

export function redirectUri() {
  return `${getSiteUrl()}/api/youtube/callback`;
}

export function oauthClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new Error('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET не заданы');
  return new google.auth.OAuth2(id, secret, redirectUri());
}

export function buildAuthUrl(state: string) {
  return oauthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // гарантирует выдачу refresh_token
    include_granted_scopes: true,
    scope: YT_SCOPES,
    state,
  });
}

export async function saveAccountFromCode(userId: string, code: string) {
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error('Google не выдал refresh-токен. Отзовите доступ в myaccount.google.com/permissions и подключите заново.');
  }
  client.setCredentials(tokens);
  const yt = google.youtube({ version: 'v3', auth: client });
  const ch = await yt.channels.list({ part: ['snippet'], mine: true });
  const channel = ch.data.items?.[0];
  if (!channel) throw new Error('У этого Google-аккаунта нет YouTube-канала. Создайте канал и повторите.');

  const { error } = await supabaseAdmin()
    .from('youtube_accounts')
    .upsert({
      user_id: userId,
      channel_id: channel.id,
      channel_title: channel.snippet?.title ?? null,
      refresh_token_enc: encrypt(tokens.refresh_token),
      scope: tokens.scope ?? YT_SCOPES.join(' '),
      connected_at: new Date().toISOString(),
    } as never);
  if (error) throw new Error(error.message);
  return { channelTitle: channel.snippet?.title ?? '' };
}

export async function getAccountInfo(userId: string) {
  const { data } = await supabaseAdmin()
    .from('youtube_accounts')
    .select('channel_id, channel_title, connected_at')
    .eq('user_id', userId)
    .maybeSingle();
  return data as { channel_id: string; channel_title: string; connected_at: string } | null;
}

export async function disconnectAccount(userId: string) {
  const { data } = await supabaseAdmin()
    .from('youtube_accounts')
    .select('refresh_token_enc')
    .eq('user_id', userId)
    .maybeSingle();
  const row = data as { refresh_token_enc: string } | null;
  if (row) {
    try {
      await oauthClient().revokeToken(decrypt(row.refresh_token_enc));
    } catch {
      /* токен мог быть уже отозван — это не помеха */
    }
  }
  await supabaseAdmin().from('youtube_accounts').delete().eq('user_id', userId);
}

async function youtubeFor(userId: string): Promise<youtube_v3.Youtube> {
  const { data } = await supabaseAdmin()
    .from('youtube_accounts')
    .select('refresh_token_enc')
    .eq('user_id', userId)
    .maybeSingle();
  const row = data as { refresh_token_enc: string } | null;
  if (!row) throw new YouTubeNotConnected();
  const client = oauthClient();
  client.setCredentials({ refresh_token: decrypt(row.refresh_token_enc) });
  return google.youtube({ version: 'v3', auth: client });
}

export class YouTubeNotConnected extends Error {
  constructor() {
    super('YouTube-аккаунт не подключён. Подключите его в разделе «Настройки».');
  }
}

export interface UploadInput {
  userId: string;
  videoPath: string;
  thumbnailPath?: string;
  title: string;
  description: string;
  tags: string[];
  privacy: Privacy;
}

export async function uploadToYouTube(i: UploadInput): Promise<{ videoId: string; thumbnailWarning?: string }> {
  const yt = await youtubeFor(i.userId);
  const res = await yt.videos.insert({
    part: ['snippet', 'status'],
    notifySubscribers: false,
    requestBody: {
      snippet: {
        title: i.title.slice(0, 100),
        description: i.description,
        tags: i.tags,
        categoryId: '10', // Music
      },
      status: { privacyStatus: i.privacy, selfDeclaredMadeForKids: false },
    },
    media: { body: createReadStream(i.videoPath) },
  });
  const videoId = res.data.id;
  if (!videoId) throw new Error('YouTube не вернул идентификатор видео');

  let thumbnailWarning: string | undefined;
  if (i.thumbnailPath) {
    try {
      await yt.thumbnails.set({ videoId, media: { body: createReadStream(i.thumbnailPath) } });
    } catch (e) {
      // Кастомные обложки доступны только для подтверждённых каналов — это не ошибка публикации.
      thumbnailWarning = 'Видео загружено, но YouTube не принял обложку (нужен подтверждённый канал).';
      console.warn('[youtube] thumbnails.set', (e as Error).message);
    }
  }
  return { videoId, thumbnailWarning };
}

export type RemoteState = 'processing' | 'done' | 'failed';

export async function checkRemote(userId: string, videoId: string): Promise<{ state: RemoteState; reason?: string }> {
  const yt = await youtubeFor(userId);
  const r = await yt.videos.list({ part: ['status'], id: [videoId] });
  const st = r.data.items?.[0]?.status;
  if (!st) return { state: 'failed', reason: 'Видео не найдено на YouTube (возможно, удалено).' };
  switch (st.uploadStatus) {
    case 'processed':
      return { state: 'done' };
    case 'failed':
      return { state: 'failed', reason: `YouTube не смог обработать видео (${st.failureReason ?? 'причина не указана'}).` };
    case 'rejected':
      return { state: 'failed', reason: `YouTube отклонил видео (${st.rejectionReason ?? 'причина не указана'}).` };
    default:
      return { state: 'processing' };
  }
}

/** Человекочитаемое объяснение ошибки Google API. */
export function friendlyYouTubeError(e: unknown): string {
  if (e instanceof YouTubeNotConnected) return e.message;
  const err = e as {
    message?: string;
    code?: number | string;
    errors?: Array<{ reason?: string }>;
    response?: { data?: { error?: { errors?: Array<{ reason?: string }>; message?: string } | string } };
  };
  const data = err.response?.data?.error;
  const reason =
    err.errors?.[0]?.reason ?? (typeof data === 'object' ? data?.errors?.[0]?.reason : undefined) ?? '';
  const msg = err.message ?? '';

  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded')
    return 'Исчерпана суточная квота YouTube API (по умолчанию ≈6 загрузок в сутки). Квота обновится в полночь по тихоокеанскому времени — повторите позже или запросите увеличение квоты в Google Cloud.';
  if (reason === 'uploadLimitExceeded') return 'Достигнут лимит загрузок канала на YouTube. Повторите позже.';
  if (reason === 'youtubeSignupRequired' || reason === 'channelNotFound')
    return 'У аккаунта нет YouTube-канала. Создайте канал и подключите аккаунт заново.';
  if (reason === 'insufficientPermissions' || reason === 'forbidden')
    return 'Недостаточно прав у токена. Отключите и заново подключите YouTube-аккаунт, разрешив загрузку видео.';
  if (msg.includes('invalid_grant') || reason === 'authError')
    return 'Доступ к YouTube отозван или истёк. Подключите аккаунт заново в разделе «Настройки».';
  if (reason === 'invalidTags' || reason === 'invalidDescription' || reason === 'invalidTitle')
    return 'YouTube отклонил название, описание или теги. Проверьте, что нет запрещённых символов, и сократите текст.';
  if (/ENOTFOUND|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg))
    return 'Сетевая ошибка при обращении к YouTube. Повторите попытку.';
  return `Ошибка YouTube: ${msg || 'неизвестная ошибка'}`;
}
