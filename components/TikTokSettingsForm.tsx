'use client';

import { DEFAULT_TIKTOK_SETTINGS, type TikTokSettings } from '@/lib/tiktok-settings';

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`rounded-lg border px-3 py-1.5 text-xs transition ${value === v ? 'border-accent bg-accent/20 text-white' : 'border-line bg-surface2 text-zinc-400 hover:text-white'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function TikTokSettingsForm({ value, onChange, audioDuration }: { value: TikTokSettings; onChange: (s: TikTokSettings) => void; audioDuration?: number | null }) {
  const set = <K extends keyof TikTokSettings>(k: K, v: TikTokSettings[K]) => onChange({ ...value, [k]: v });
  const short = audioDuration != null && audioDuration < 35;

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2.5 text-sm text-zinc-200">
        <input type="checkbox" className="h-4 w-4 accent-violet-500" checked={value.showText} onChange={(e) => set('showText', e.target.checked)} />
        Показывать текст поверх обложки
      </label>
      {value.showText && (
        <>
          <label className="block">
            <span className="label">Текст на видео (можно изменить)</span>
            <input
              className="input"
              type="text"
              maxLength={80}
              value={value.overlayText ?? ''}
              onChange={(e) => set('overlayText', e.target.value)}
              placeholder="Название бита или свой текст"
            />
            <span className="mt-1 block text-xs text-zinc-500">Этот текст будет встроен в ролик. Проверьте предпросмотр перед отправкой в TikTok.</span>
          </label>
          <div><div className="label">Положение текста</div>
            <Seg value={value.textPosition} onChange={(v) => set('textPosition', v)} options={[['top', 'Сверху'], ['center', 'По центру'], ['bottom', 'Снизу']]} /></div>
          <div><div className="label">Анимация появления</div>
            <Seg value={value.textAnimation} onChange={(v) => set('textAnimation', v)} options={[['none', 'Без анимации'], ['fade', 'Плавно'], ['slide_up', 'Снизу вверх']]} /></div>
        </>
      )}
      <div><div className="label">Заполнение кадра 9:16</div>
        <Seg value={value.fitMode} onChange={(v) => set('fitMode', v)} options={[['stretch', 'Растянуть на весь экран'], ['blur', 'Размытый фон']]} />
        <p className="mt-2 text-xs text-zinc-500">Растянуть — как на твоём примере: изображение заполняет весь экран, пропорции меняются. Размытый фон сохраняет исходные пропорции.</p>
      </div>
      <div><div className="label">Эффект изображения</div>
        <Seg value={value.effect} onChange={(v) => set('effect', v)} options={[['none', 'Нет'], ['zoom_in', 'Приближение'], ['zoom_out', 'Отдаление'], ['pan', 'Лёгкий сдвиг']]} /></div>
      <label className="flex items-center gap-2.5 text-sm text-zinc-200">
        <input type="checkbox" className="h-4 w-4 accent-violet-500" checked={value.fadeOut} onChange={(e) => set('fadeOut', e.target.checked)} />
        Плавно затухающий звук в конце
      </label>
      {short && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          Бит короче 35 секунд ({Math.round(audioDuration!)} с). Что сделать с длительностью?
          <div className="mt-2">
            <Seg value={value.shortAudio} onChange={(v) => set('shortAudio', v)}
              options={[['native', `Оставить ${Math.round(audioDuration!)} с (без добавления звука)`], ['pad_silence', 'Добавить тишину до 35 с']]} />
          </div>
        </div>
      )}
    </div>
  );
}

export { DEFAULT_TIKTOK_SETTINGS };
