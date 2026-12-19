import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'О BeatFlow — музыкальная студия',
  description: 'BeatFlow помогает независимым музыкальным авторам готовить и публиковать собственные релизы.',
};

export default function AboutPage() {
  const supportEmail = process.env.BEATFLOW_SUPPORT_EMAIL?.trim();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 py-12 sm:px-8">
      <header className="flex items-center justify-between gap-4">
        <Link href="/login" className="text-lg font-semibold tracking-tight text-white">BeatFlow</Link>
        <Link href="/login" className="btn-primary">Открыть студию</Link>
      </header>

      <section className="py-20 sm:py-28">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">Music workspace for independent creators</p>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-6xl">Твоя музыка. Твои релизы. Твой контроль.</h1>
        <p className="mt-6 max-w-2xl text-base leading-8 text-zinc-300 sm:text-lg">
          BeatFlow — рабочее пространство для независимых музыкальных авторов и продюсеров.
          Загружайте собственные биты, сохраняйте оформление, создавайте вертикальные видео
          и готовьте публикации на YouTube и TikTok.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="btn-primary">Войти или создать аккаунт</Link>
          <Link href="/terms" className="btn-ghost">Условия сервиса</Link>
        </div>
      </section>

      <section className="grid gap-4 border-t border-line py-10 sm:grid-cols-3">
        <article className="card p-5">
          <h2 className="font-semibold text-white">Работа с релизом</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-400">Храните аудио, обложки, описания и собственные пресеты в одном кабинете.</p>
        </article>
        <article className="card p-5">
          <h2 className="font-semibold text-white">Видео для площадок</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-400">Создавайте вертикальные TikTok-ролики и горизонтальные видео для YouTube из своих материалов.</p>
        </article>
        <article className="card p-5">
          <h2 className="font-semibold text-white">Публикация под контролем</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-400">Подключайте аккаунты через официальные OAuth-интеграции, проверяйте предпросмотр и подтверждайте каждую отправку.</p>
        </article>
      </section>

      <section className="max-w-3xl py-8">
        <h2 className="text-xl font-semibold text-white">Как работает публикация в TikTok</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-zinc-300">
          <li>Автор подключает собственный TikTok-аккаунт через официальный экран разрешений TikTok.</li>
          <li>BeatFlow показывает готовый ролик, подпись и доступные настройки публикации.</li>
          <li>Видео отправляется только после явного подтверждения автора.</li>
          <li>Статус обработки проверяется через Content Posting API; публикация может занять несколько минут.</li>
        </ol>
        <p className="mt-4 text-xs leading-5 text-zinc-500">
          До прохождения аудита TikTok ограничивает прямые публикации приложений режимом «Только я».
          Доступные настройки и лимиты определяются самим TikTok.
        </p>
      </section>

      <section className="mt-auto border-t border-line pt-6 text-sm text-zinc-400">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span>© 2026 BeatFlow</span>
          <nav className="flex flex-wrap gap-4">
            <Link href="/terms" className="hover:text-white">Условия использования</Link>
            <Link href="/privacy" className="hover:text-white">Политика конфиденциальности</Link>
            {supportEmail ? <a href={`mailto:${supportEmail}`} className="hover:text-white">Связаться с нами</a> : null}
          </nav>
        </div>
      </section>
    </main>
  );
}
