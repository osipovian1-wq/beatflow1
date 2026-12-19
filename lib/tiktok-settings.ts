// Настройки TikTok-видео. Без Node-зависимостей — безопасно импортировать и в браузере.
export const TIKTOK_SECONDS = 35;

export type TextPosition = 'top' | 'center' | 'bottom';
export type TextAnimation = 'none' | 'fade' | 'slide_up';
export type VideoEffect = 'none' | 'zoom_in' | 'zoom_out' | 'pan';
/** native: видео = длина бита (если он короче 35 с). pad_silence: добить тишиной до 35 с — только по явному разрешению. */
export type ShortAudioMode = 'native' | 'pad_silence';
export type TikTokFitMode = 'stretch' | 'blur';

export interface TikTokSettings {
  showText: boolean;
  /** Optional editable text baked into the rendered video. Undefined keeps the release title for legacy/default renders. */
  overlayText?: string;
  textPosition: TextPosition;
  textAnimation: TextAnimation;
  effect: VideoEffect;
  fitMode: TikTokFitMode;
  shortAudio: ShortAudioMode;
  fadeOut: boolean;
}

export const DEFAULT_TIKTOK_SETTINGS: TikTokSettings = {
  showText: true,
  textPosition: 'bottom',
  textAnimation: 'fade',
  effect: 'zoom_in',
  fitMode: 'stretch',
  shortAudio: 'native',
  fadeOut: true,
};

export function normalizeSettings(raw: unknown): TikTokSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T =>
    typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d;
  return {
    showText: typeof r.showText === 'boolean' ? r.showText : DEFAULT_TIKTOK_SETTINGS.showText,
    overlayText: typeof r.overlayText === 'string' ? r.overlayText.slice(0, 80) : undefined,
    textPosition: pick(r.textPosition, ['top', 'center', 'bottom'] as const, DEFAULT_TIKTOK_SETTINGS.textPosition),
    textAnimation: pick(r.textAnimation, ['none', 'fade', 'slide_up'] as const, DEFAULT_TIKTOK_SETTINGS.textAnimation),
    effect: pick(r.effect, ['none', 'zoom_in', 'zoom_out', 'pan'] as const, DEFAULT_TIKTOK_SETTINGS.effect),
    fitMode: pick(r.fitMode, ['stretch', 'blur'] as const, DEFAULT_TIKTOK_SETTINGS.fitMode),
    shortAudio: pick(r.shortAudio, ['native', 'pad_silence'] as const, DEFAULT_TIKTOK_SETTINGS.shortAudio),
    fadeOut: typeof r.fadeOut === 'boolean' ? r.fadeOut : DEFAULT_TIKTOK_SETTINGS.fadeOut,
  };
}

