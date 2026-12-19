import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Удаление данных — BeatFlow',
  description: 'Как отключить TikTok и запросить удаление данных и аккаунта BeatFlow.',
};

export const dynamic = 'force-dynamic';

export default function DataDeletionPage() {
  const supportEmail = process.env.BEATFLOW_SUPPORT_EMAIL?.trim();
  const operator = process.env.BEATFLOW_OPERATOR_NAME?.trim() || 'Владелец проекта BeatFlow';

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-5 py-10 sm:px-8">
      <Link href="/about" className="text-sm text-violet-300 hover:text-white">← BeatFlow</Link>
      <article className="mt-8">
        <p className="text-xs uppercase tracking-widest text-zinc-500">Последнее обновление: 19 декабря 2026 года</p>
        <h1 className="mt-3 text-3xl font-bold text-white">Отключение интеграций и удаление данных</h1>
        <p className="mt-4 leading-7 text-zinc-300">
          Вы можете отключить TikTok от BeatFlow и запросить удаление данных, связанных с вашим
          аккаунтом. Оператор сервиса: <strong>{operator}</strong>.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">1. Отключить TikTok</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-6 text-sm leading-7 text-zinc-300">
          <li>Войдите в BeatFlow под своим аккаунтом.</li>
          <li>Откройте раздел «Настройки».</li>
          <li>В блоке TikTok нажмите «Отключить» и подтвердите действие.</li>
        </ol>
        <p className="mt-3 text-sm leading-7 text-zinc-300">
          BeatFlow отправляет запрос на отзыв OAuth-доступа TikTok и удаляет сохранённые в BeatFlow
          токены подключения. Если TikTok временно недоступен, локальная запись всё равно удаляется,
          а внешний отзыв доступа может потребовать повторного действия в настройках безопасности TikTok.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">2. Запросить удаление аккаунта и данных</h2>
        <p className="mt-3 text-sm leading-7 text-zinc-300">
          Чтобы запросить удаление аккаунта BeatFlow и связанных с ним данных, напишите оператору
          с адреса электронной почты, привязанного к вашему аккаунту. В теме письма укажите
          «Запрос на удаление данных BeatFlow». Не отправляйте пароль, OAuth-токены или другие секреты.
        </p>
        {supportEmail ? (
          <a className="btn-primary mt-4 inline-flex" href={`mailto:${supportEmail}?subject=${encodeURIComponent('Запрос на удаление данных BeatFlow')}`}>
            Запросить удаление по email
          </a>
        ) : (
          <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-6 text-amber-100">
            Адрес поддержки ещё не настроен. Оператор должен указать рабочий адрес в переменной
            BEATFLOW_SUPPORT_EMAIL до публичного запуска и отправки приложения на аудит TikTok.
          </p>
        )}

        <h2 className="mt-8 text-xl font-semibold text-white">3. Что удаляется</h2>
        <p className="mt-3 text-sm leading-7 text-zinc-300">
          После проверки запроса оператор удаляет аккаунт BeatFlow и связанные с ним пользовательские
          материалы и записи, включая загруженные аудиофайлы, обложки, созданные видео, пресеты,
          историю действий и сохранённые OAuth-токены, за исключением данных, которые необходимо
          сохранить по закону или для разрешения споров и обеспечения безопасности.
        </p>
        <p className="mt-3 text-sm leading-7 text-zinc-300">
          Удаление данных из BeatFlow само по себе не удаляет видео, которые вы ранее опубликовали
          на TikTok или YouTube. Удалите такие публикации отдельно в соответствующем приложении.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">4. Сроки и подтверждение</h2>
        <p className="mt-3 text-sm leading-7 text-zinc-300">
          Оператор подтвердит получение запроса, проверит право заявителя на аккаунт и сообщит
          о результате и сроке обработки ответа. Если запрос нельзя выполнить полностью, оператор
          объяснит причину и укажет, какие данные должны быть сохранены и почему.
        </p>
      </article>
      <footer className="mt-10 flex flex-wrap gap-5 border-t border-line pt-5 text-sm text-zinc-500">
        <Link href="/privacy" className="hover:text-white">Политика конфиденциальности</Link>
        <Link href="/terms" className="hover:text-white">Условия использования</Link>
        <Link href="/about" className="hover:text-white">О BeatFlow</Link>
      </footer>
    </main>
  );
}
