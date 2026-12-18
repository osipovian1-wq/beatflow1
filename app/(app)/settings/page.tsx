import { Youtube } from 'lucide-react';
import { currentUser } from '@/lib/supabase/server';
import { getAccountInfo } from '@/lib/youtube';
import { Alert, PageTitle } from '@/components/ui';
import { YouTubeConnect } from '@/components/YouTubeConnect';
import { formatDate } from '@/lib/format';

const MESSAGES: Record<string, [('green' | 'red' | 'amber'), string]> = {
  connected: ['green', 'YouTube-аккаунт подключён.'],
  denied: ['amber', 'Вы отменили доступ в окне Google. Аккаунт не подключён.'],
  bad_state: ['red', 'Не удалось подтвердить запрос (защита от подделки). Попробуйте подключиться ещё раз.'],
  not_configured: ['red', 'На сервере не заданы GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET. См. README.'],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ yt?: string; msg?: string }> }) {
  const sp = await searchParams;
  const user = (await currentUser())!;
  const account = await getAccountInfo(user.id);
  const note = sp.yt === 'error' ? (['red', sp.msg ?? 'Не удалось подключить аккаунт.'] as const) : sp.yt ? MESSAGES[sp.yt] : null;

  return (
    <>
      <PageTitle title="Настройки" subtitle={user.email ?? ''} />
      {note && <div className="mb-5"><Alert tone={note[0]}>{note[1]}</Alert></div>}

      <section className="card max-w-2xl p-5">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-white"><Youtube className="h-5 w-5 text-red-400" /> YouTube</h2>
        <p className="mb-4 text-sm text-zinc-400">
          Подключение через OAuth 2.0. BeatFlow получает только право загружать видео и читать название канала; токен хранится на сервере в зашифрованном виде.
          Отозвать доступ можно здесь или в настройках аккаунта Google.
        </p>
        <YouTubeConnect connected={!!account} channelTitle={account?.channel_title ?? null} connectedAt={account ? formatDate(account.connected_at, true) : null} />
      </section>
    </>
  );
}
