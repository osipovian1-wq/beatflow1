export type YtStatus = 'idle' | 'pending' | 'preparing' | 'uploading' | 'processing' | 'published' | 'error';
export type TtStatus = 'idle' | 'pending' | 'rendering' | 'ready' | 'error';
export type Privacy = 'private' | 'unlisted' | 'public';

export interface SocialLinks {
  instagram?: string;
  youtube?: string;
  tiktok?: string;
  soundcloud?: string;
  beatstars?: string;
  telegram?: string;
  website?: string;
}

export interface Beat {
  id: string;
  user_id: string;
  preset_id: string | null;
  title: string;
  description: string;
  bpm: number | null;
  musical_key: string | null;
  genre: string | null;
  tags: string[];
  social_links: SocialLinks;
  contact_info: string;
  audio_path: string;
  audio_name: string;
  audio_size: number;
  audio_duration: number | null;
  cover_path: string;
  yt_method: 'youtube_api' | 'tunetotube_manual' | null;
  yt_status: YtStatus;
  yt_video_id: string | null;
  yt_url: string | null;
  yt_error: string | null;
  yt_started_at: string | null;
  yt_finished_at: string | null;
  tt_status: TtStatus;
  tt_video_path: string | null;
  tt_settings: Record<string, unknown>;
  tt_error: string | null;
  tt_version: number;
  tt_created_at: string | null;
  tt_duration_sec?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Preset {
  id: string;
  user_id: string;
  name: string;
  title_template: string;
  description: string;
  cover_path: string | null;
  bpm: number | null;
  musical_key: string | null;
  genre: string | null;
  tags: string[];
  social_links: SocialLinks;
  contact_info: string;
  created_at: string;
  updated_at: string;
}

export interface HistoryItem {
  id: number;
  beat_id: string | null;
  event: string;
  message: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export const YT_LABEL: Record<YtStatus, string> = {
  idle: 'Не опубликовано',
  pending: 'Ожидает публикации',
  preparing: 'Подготовка файлов',
  uploading: 'Загрузка',
  processing: 'Обработка',
  published: 'Опубликовано',
  error: 'Ошибка публикации',
};

export const TT_LABEL: Record<TtStatus, string> = {
  idle: 'Не создано',
  pending: 'В очереди',
  rendering: 'Рендер',
  ready: 'Готово',
  error: 'Ошибка',
};

export const YT_BUSY: YtStatus[] = ['preparing', 'uploading', 'processing'];
export const TT_BUSY: TtStatus[] = ['pending', 'rendering'];

export const AUDIO_EXT = ['mp3', 'wav', 'flac', 'm4a'] as const;
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp'] as const;
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
