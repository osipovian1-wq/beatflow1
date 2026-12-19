'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, CheckCircle2, ExternalLink, Loader2, Music2, RefreshCw, Send,
} from 'lucide-react';
import { Modal } from '@/components/ui';

type CreatorInfo = {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
  can_post?: boolean;
  audited?: boolean;
  accountIsPrivate?: boolean;
};

type TikTokPost = {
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

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Все пользователи',
  MUTUAL_FOLLOW_FRIENDS: 'Друзья',
  FOLLOWER_OF_CREATOR: 'Подписчики',
  SELF_ONLY: 'Только я',
};

const STATUS_LABELS: Record<TikTokPost['status'], string> = {
  queued: 'В очереди',
  uploading: 'Загрузка видео',
  processing: 'TikTok обрабатывает видео',
  published: 'Опубликовано',
  failed: 'Ошибка публикации',
};

function privacyLabel(value: string) {
  return PRIVACY_LABELS[value] || value;
}

export function TikTokPublisher({
  beatId,
  beatTitle,
  beatDescription,
  videoUrl,
  connected,
  initialPost,
}: {
  beatId: string;
  beatTitle: string;
  beatDescription: string;
  videoUrl: string | null;
  connected: boolean;
  initialPost: TikTokPost | null;
}) {
  const router = useRouter();
  const [creator, setCreator] = useState<CreatorInfo | null>(null);
  const [creatorLoading, setCreatorLoading] = useState(false);
  const [creatorError, setCreatorError] = useState('');
  const [caption, setCaption] = useState(beatTitle + (beatDescription ? '\n' + beatDescription : ''));
  const [privacy, setPrivacy] = useState('');
  const [allowComments, setAllowComments] = useState(false);
  const [allowDuet, setAllowDuet] = useState(false);
  const [allowStitch, setAllowStitch] = useState(false);
  const [brandContent, setBrandContent] = useState(false);
  const [brandOrganic, setBrandOrganic] = useState(false);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [privateAccountConfirmed, setPrivateAccountConfirmed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [post, setPost] = useState<TikTokPost | null>(initialPost);
  const [error, setError] = useState('');

  const active = post !== null && ['queued', 'uploading', 'processing'].includes(post.status);
  const busy = publishing || active;
  const canPublish = connected && !!creator && !!videoUrl && caption.trim().length > 0 &&
    caption.length <= 2200 && !!privacy && rightsConfirmed && creator.can_post !== false && creator.max_video_post_duration_sec > 0 && (creator.audited || (creator.accountIsPrivate && privateAccountConfirmed)) && !busy;

  const refreshStatus = useCallback(async () => {
    if (!post || !['queued', 'uploading', 'processing'].includes(post.status)) return;
    try {
      const response = await fetch('/api/tiktok/posts/' + post.id, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось обновить статус TikTok.');
      setPost(data.post as TikTokPost);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [post]);

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    setCreatorLoading(true);
    fetch('/api/tiktok/creator', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не удалось получить настройки TikTok.');
        if (cancelled) return;
        const info = data as CreatorInfo;
        setCreator(info);
        const allowed = info.audited
          ? info.privacy_level_options
          : info.privacy_level_options.filter((value) => value === 'SELF_ONLY');
        setPrivacy((old) => old && allowed.includes(old) ? old : '');
        setAllowComments(false);
        setAllowDuet(false);
        setAllowStitch(false);
        setCreatorError(info.can_post === false
          ? 'TikTok сейчас не разрешает этому аккаунту публиковать видео. Попробуйте позже.'
          : (!info.audited && !info.accountIsPrivate
            ? 'Для тестовой публикации переведите TikTok-аккаунт в закрытый режим, затем обновите страницу.'
            : ''));
      })
      .catch((e) => {
        if (!cancelled) setCreatorError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setCreatorLoading(false);
      });
    return () => { cancelled = true; };
  }, [connected]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => void refreshStatus(), 15_000);
    return () => window.clearInterval(timer);
  }, [active, refreshStatus]);

  const publicUrl = useMemo(() => {
    const id = post?.public_post_ids?.[0];
    return id ? 'https://www.tiktok.com/video/' + encodeURIComponent(id) : null;
  }, [post]);

  async function publish() {
    if (!canPublish) return;
    setPublishing(true);
    setError('');
    setConfirmOpen(false);
    try {
      const response = await fetch('/api/beats/' + beatId + '/tiktok/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caption: caption.trim(),
          privacyLevel: privacy,
          disableComment: !allowComments,
          disableDuet: !allowDuet,
          disableStitch: !allowStitch,
          brandContentToggle: brandContent,
          brandOrganicToggle: brandOrganic,
          musicRightsConfirmed: rightsConfirmed,
          privateAccountConfirmed,
          confirmed: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось начать публикацию.');
      setPost(data.post as TikTokPost);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  if (!connected) {
    return (
      <section className="card min-w-0 max-w-full p-4 sm:p-5">
        <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-white"><Music2 className="h-5 w-5 text-pink-400" /> Публикация в TikTok</h3>
        <p className="mb-3 text-sm text-zinc-400">Сначала подключите TikTok в разделе «Настройки», затем вернитесь к этому релизу.</p>
        <a className="btn-primary inline-flex" href="/settings">Подключить TikTok</a>
      </section>
    );
  }

  return (
    <section className="card min-w-0 max-w-full space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold text-white"><Music2 className="h-5 w-5 text-pink-400" /> Публикация в TikTok</h3>
        {post && (
          <span className={'rounded-full border px-2.5 py-1 text-xs ' + (
            post.status === 'published' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' :
            post.status === 'failed' ? 'border-red-500/30 bg-red-500/10 text-red-300' :
            'border-sky-500/30 bg-sky-500/10 text-sky-300'
          )}>{STATUS_LABELS[post.status]}</span>
        )}
      </div>

      {creatorLoading && <p className="flex items-center gap-2 text-sm text-zinc-400"><Loader2 className="h-4 w-4 animate-spin" /> Загружаем настройки аккаунта TikTok…</p>}
      {creatorError && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{creatorError}</div>}

      {videoUrl ? (
        <div className="grid min-w-0 gap-4 sm:grid-cols-[112px_minmax(0,1fr)]">
          <video src={videoUrl} controls playsInline preload="metadata" className="mx-auto aspect-[9/16] max-h-52 w-auto rounded-xl bg-black object-contain sm:mx-0" />
          <div className="min-w-0 self-center text-sm text-zinc-400">
            <div className="font-medium text-white">{creator?.creator_nickname || 'TikTok'}</div>
            {creator?.creator_username && <div className="mt-0.5 text-xs text-zinc-500">@{creator.creator_username}</div>}
            <div className="mt-2 text-xs text-zinc-400">Видео: {beatTitle}</div>
            <p className="mt-1">Проверьте готовый ролик перед отправкой. Публикация начнётся только после отдельного подтверждения.</p>
            <p className="mt-2 text-xs text-zinc-500">Текст, встроенный в видео, можно изменить в настройках блока TikTok и пересоздать ролик. Подпись и хештеги редактируются ниже.</p>
            {creator && <p className="mt-2 text-xs">Лимит аккаунта: до {creator.max_video_post_duration_sec} сек.</p>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-zinc-400">Предпросмотр появится после успешного создания TikTok-видео.</p>
      )}

      {creator && (
        <>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-200">Описание и хештеги</span>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={2200}
              rows={4}
              disabled={busy}
              className="w-full rounded-xl border border-line bg-surface2 px-3 py-2.5 text-sm text-white outline-none focus:border-accent"
              placeholder="Добавьте описание и хештеги…"
            />
            <span className="block text-right text-xs text-zinc-500">{caption.length}/2200</span>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-200">Кто может смотреть</span>
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value)}
              disabled={busy}
              className="w-full rounded-xl border border-line bg-surface2 px-3 py-2.5 text-sm text-white outline-none focus:border-accent"
            >
              <option value="" disabled>Выберите видимость публикации…</option>
              {(creator.audited ? creator.privacy_level_options : creator.privacy_level_options.filter((option) => option === 'SELF_ONLY')).map((option) => (
                <option key={option} value={option}>{privacyLabel(option)}</option>
              ))}
            </select>
            <span className="block text-xs text-zinc-500">TikTok требует, чтобы вы сами выбрали уровень доступа для каждой публикации.</span>
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { label: 'Разрешить комментарии', value: allowComments, set: setAllowComments, locked: creator.comment_disabled },
              { label: 'Разрешить Duet', value: allowDuet, set: setAllowDuet, locked: creator.duet_disabled },
              { label: 'Разрешить Stitch', value: allowStitch, set: setAllowStitch, locked: creator.stitch_disabled },
              { label: 'Реклама моего бренда', value: brandOrganic, set: setBrandOrganic, locked: false },
              { label: 'Брендированный контент', value: brandContent, set: setBrandContent, locked: false },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-2 rounded-lg border border-line bg-surface2 px-3 py-2.5 text-sm text-zinc-300">
                <input type="checkbox" checked={item.value} disabled={busy || item.locked} onChange={(e) => item.set(e.target.checked)} />
                <span>{item.label}</span>
                {item.locked && <span className="ml-auto text-[10px] text-zinc-500">Отключено в TikTok</span>}
              </label>
            ))}
          </div>
        </>
      )}

      <label className="flex items-start gap-2 rounded-xl border border-line bg-surface2 p-3 text-sm text-zinc-300">
        <input className="mt-0.5" type="checkbox" checked={rightsConfirmed} onChange={(e) => setRightsConfirmed(e.target.checked)} disabled={busy} />
        <span>Подтверждаю TikTok Music Usage Confirmation: у меня есть необходимые права на музыку и все материалы этого видео.</span>
      </label>

      {!creator?.audited && (
        <label className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-sm text-amber-100">
          <input className="mt-0.5" type="checkbox" checked={privateAccountConfirmed} onChange={(e) => setPrivateAccountConfirmed(e.target.checked)} disabled={busy} />
          <span>Подтверждаю, что мой TikTok-аккаунт переведён в закрытый режим. До аудита публикации доступны только в режиме «Только я».</span>
        </label>
      )}

      {post?.status === 'published' && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          <div className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-4 w-4" /> Видео опубликовано в TikTok.</div>
          {publicUrl && <a className="mt-2 inline-flex items-center gap-1 underline" href={publicUrl} target="_blank" rel="noreferrer">Открыть видео <ExternalLink className="h-3.5 w-3.5" /></a>}
          {post.published_at && <p className="mt-1 text-xs text-emerald-200/70">{new Date(post.published_at).toLocaleString()}</p>}
        </div>
      )}

      {post?.status === 'failed' && (
        <div className="rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-200">
          <div className="flex items-center gap-2 font-medium"><AlertTriangle className="h-4 w-4" /> Не удалось опубликовать видео.</div>
          <p className="mt-1">{post.fail_reason || 'TikTok вернул ошибку без пояснения.'}</p>
        </div>
      )}

      {active && (
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3 text-sm text-sky-200">
          <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {STATUS_LABELS[post.status]}</div>
          <p className="mt-1 text-xs text-sky-200/70">TikTok может обрабатывать видео несколько минут. После завершения обработки ролик появится в профиле. BeatFlow проверяет статус примерно каждые 15 секунд.</p>
        </div>
      )}

      {error && <p className="text-sm text-red-300">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={!canPublish || creatorLoading}
          onClick={() => setConfirmOpen(true)}
        >
          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {post?.status === 'failed' ? 'Повторить публикацию' : 'Опубликовать в TikTok'}
        </button>
        {post && <button type="button" className="btn-ghost" disabled={active} onClick={() => void refreshStatus()}><RefreshCw className="h-4 w-4" /> Обновить статус</button>}
      </div>

      <p className="text-xs leading-5 text-zinc-500">
        {creator?.audited ? 'Доступные варианты зависят от настроек TikTok-аккаунта.' : 'Пока приложение BeatFlow не прошло аудит TikTok, разрешена только публикация «Только я». Для теста сам TikTok-аккаунт должен быть закрытым.'}
      </p>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Подтвердить публикацию?">
        <div className="space-y-3 text-sm text-zinc-300">
          <p>BeatFlow отправит этот готовый ролик в TikTok. Автоматической публикации без этого подтверждения нет.</p>
          <div className="rounded-xl border border-line bg-surface2 p-3">
            <div className="font-medium text-white">{beatTitle}</div>
            <p className="mt-1 whitespace-pre-wrap text-xs text-zinc-400">{caption}</p>
            <p className="mt-2 text-xs text-zinc-400">Видимость: {privacyLabel(privacy)}</p>
          </div>
          <p className="text-xs text-zinc-500">Проверьте права на музыку и рекламное раскрытие. После отправки отменить публикацию из BeatFlow может быть невозможно.</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setConfirmOpen(false)}>Назад</button>
          <button type="button" className="btn-primary" disabled={!canPublish} onClick={() => void publish()}>
            {publishing && <Loader2 className="h-4 w-4 animate-spin" />} Да, отправить
          </button>
        </div>
      </Modal>
    </section>
  );
}
