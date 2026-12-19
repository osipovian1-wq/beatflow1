import { Youtube, Music2 } from 'lucide-react';
import { currentUser } from '@/lib/supabase/server';
import { getAccountInfo } from '@/lib/youtube';
import { getTikTokAccountInfo } from '@/lib/tiktok';
import { Alert, PageTitle } from '@/components/ui';
import { YouTubeConnect } from '@/components/YouTubeConnect';
import { TikTokConnect } from '@/components/TikTokConnect';
import { formatDate } from '@/lib/format';

const MESSAGES: Record<string, [('green' | 'red' | 'amber'), string]> = {
  connected: ['green', 'YouTube-аккаунт подключён.'],
  denied: ['amber', 'Вы отменили доступ в окне Google. Аккаунт не подключён.'],
  bad_state: ['red', 'Не удалось подтвердить запрос (защита от подделки). Попробуйте подключиться ещё раз.'],
  not_configured: ['red', 'На сервере не заданы GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET. См. README.'],
};

const TT_MESSAGES: Record<string, [('green' | 'red' | 'amber'), string]> = {
  connected: ['green', 'TikTok-аккаунт подключён.'],
  denied: ['amber', 'Вы отменили доступ в TikTok. Аккаунт не подключён.'],
  bad_state: ['red', 'Не удалось подтвердить запрос TikTok. Попробуйте ещё раз.'],
  not_configured: ['red', 'На Render не заданы TIKTOK_CLIENT_KEY и TIKTOK_CLIENT_SECRET.'],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ yt?: string; tt?: string; msg?: string }> }) {
  const sp = await searchParams;
  const user = (await currentUser())!;
  const [account, tiktokAccount] = await Promise.all([
    getAccountInfo(user.id),
    getTikTokAccountInfo(user.id),
  ]);
  const note = sp.yt === 'error'
    ? (['red', sp.msg ?? 'Не удалось подключить аккаунт.'] as const)
    : sp.yt ? MESSAGES[sp.yt] : null;
  const ttNote = sp.tt === 'error'
    ? (['red', sp.msg ?? 'Не удалось подключить TikTok.'] as const)
    : sp.tt ? TT_MESSAGES[sp.tt] : null;

  return (
    <>
      <PageTitle title="Настройки" subtitle={user.email ?? ''} />
      {note && <div className="mb-5"><Alert tone={note[0]}>{note[1]}</Alert></div>}
      {ttNote && <div className="mb-5"><Alert tone={ttNote[0]}>{ttNote[1]}</Alert></div>}

      <div className="grid gap-5">
        <section className="card max-w-2xl p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-white"><Youtube className="h-5 w-5 text-red-400" /> YouTube</h2>
          <p className="mb-4 text-sm text-zinc-400">
            Подключение через OAuth 2.0. BeatFlow получает только право загружать видео и читать название канала; токен хранится на сервере в зашифрованном виде.
            Отозвать доступ можно здесь или в настройках аккаунта Google.
          </p>
          <YouTubeConnect connected={!!account} channelTitle={account?.channel_title ?? null} connectedAt={account ? formatDate(account.connected_at, true) : null} />
        </section>

        <section className="card max-w-2xl p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-white"><Music2 className="h-5 w-5 text-pink-400" /> TikTok</h2>
          <p className="mb-4 text-sm text-zinc-400">
            Подключение через официальный TikTok Login Kit. BeatFlow запрашивает базовый профиль и разрешение публикации видео. Токены хранятся только на сервере в зашифрованном виде.
          </p>
          <TikTokConnect
            connected={!!tiktokAccount}
            displayName={tiktokAccount?.display_name ?? null}
            avatarUrl={tiktokAccount?.avatar_url ?? null}
            connectedAt={tiktokAccount ? formatDate(tiktokAccount.connected_at, true) : null}
          />
          <p className="mt-4 text-xs leading-5 text-zinc-500">
            Для прямой публикации приложение TikTok должно пройти проверку Content Posting API. Пока приложение не проверено, TikTok ограничивает публикации режимом «Только я».
          </p>
        </section>
      </div>
    </>
  );
}
