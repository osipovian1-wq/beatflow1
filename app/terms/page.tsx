import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Условия использования — BeatFlow',
  description: 'Правила использования музыкальной студии BeatFlow.',
};

export const dynamic = 'force-dynamic';

export default function TermsPage() {
  const operator = process.env.BEATFLOW_OPERATOR_NAME?.trim() || 'Владелец проекта BeatFlow';
  const supportEmail = process.env.BEATFLOW_SUPPORT_EMAIL?.trim();

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-5 py-10 sm:px-8">
      <Link href="/about" className="text-sm text-violet-300 hover:text-white">← BeatFlow</Link>
      <article className="mt-8">
        <p className="text-xs uppercase tracking-widest text-zinc-500">Последнее обновление: 19 декабря 2026 года</p>
        <h1 className="mt-3 text-3xl font-bold text-white">Условия использования</h1>
        <p className="mt-4 leading-7 text-zinc-300">
          Используя BeatFlow, вы соглашаетесь с этими условиями. Если вы не согласны с ними,
          не используйте сервис.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">1. О сервисе</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          BeatFlow — онлайн-рабочее пространство для музыкальных авторов и продюсеров.
          Сервис позволяет загружать собственные аудиофайлы и обложки, создавать видео для
          музыкальных релизов, управлять пресетами и по запросу пользователя передавать контент
          на поддерживаемые внешние платформы.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">2. Аккаунт и безопасность</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          Вы отвечаете за точность данных аккаунта, сохранность доступа к своей электронной почте
          и действия, совершённые после входа в ваш аккаунт. Не передавайте доступ к аккаунту
          посторонним лицам и немедленно сообщайте оператору о подозрении на несанкционированный доступ.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">3. Права на контент</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          Вы сохраняете права на загружаемые материалы. Загружая файл, вы подтверждаете, что
          владеете им или получили все необходимые разрешения на его хранение, обработку и
          публикацию. Вы предоставляете BeatFlow ограниченное техническое разрешение хранить,
          преобразовывать и передавать материалы только для выполнения выбранных вами функций.
        </p>
        <p className="mt-3 leading-7 text-zinc-300">
          Запрещено загружать материалы, нарушающие авторские и смежные права, права на изображение,
          товарные знаки, конфиденциальность или закон. Не загружайте чужую музыку, семплы,
          обложки или видео без необходимых прав. Вы несёте ответственность за подписи,
          хештеги, рекламные раскрытия и выбранную аудиторию публикации.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">4. Публикация на YouTube и TikTok</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          Подключение площадок происходит через их официальные OAuth-механизмы. BeatFlow не
          публикует контент без явного подтверждения пользователя на экране публикации. Перед
          отправкой проверьте видео, подпись, настройки видимости и права на музыку.
        </p>
        <p className="mt-3 leading-7 text-zinc-300">
          YouTube и TikTok являются независимыми сервисами и самостоятельно определяют доступные
          функции, лимиты, правила модерации и сроки обработки. До прохождения аудита TikTok
          Content Posting API прямые публикации могут быть ограничены приватным режимом «Только я».
          BeatFlow не гарантирует одобрение контента, охват, доступность публикации или сохранение
          внешнего видео.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">5. Хранение и автоочистка</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          Для контроля объёма хранилища в сервисе действует автоочистка. При стандартных настройках
          готовые TikTok-видео хранятся до 30 дней, исходные аудиофайлы — до 180 дней, история —
          до 180 дней. Оператор может изменить сроки. Некоторые исходные файлы могут удаляться
          раньше после завершения публикации на YouTube и скачивания TikTok-видео пользователем.
          Не используйте BeatFlow как единственное место хранения оригиналов — сохраняйте резервные копии.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">6. Недопустимое использование</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          Запрещены попытки обходить ограничения внешних платформ, злоупотреблять API, нарушать
          работу сервиса, загружать вредоносные файлы, публиковать незаконный контент или
          использовать BeatFlow для нарушения прав других лиц. Оператор может ограничить доступ
          при злоупотреблении или угрозе безопасности сервиса.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">7. Доступность и изменения</h2>
        <p className="mt-3 leading-7 text-zinc-300">
          BeatFlow предоставляется «как есть». Возможны технические перерывы, ошибки обработки,
          изменения функций и ограничения бесплатных ресурсов. Оператор не гарантирует
          непрерывную доступность и не отвечает за решения, сбои или изменения правил сторонних
          платформ в пределах, допускаемых применимым законом.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">8. Оператор и связь</h2>
        <p className="mt-3 leading-7 text-zinc-300">Оператор сервиса: <strong>{operator}</strong>.</p>
        {supportEmail ? (
          <p className="mt-3 leading-7 text-zinc-300">Контакт: <a className="text-violet-300 underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p>
        ) : (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-6 text-amber-100">
            Публичный контакт оператора ещё не настроен. До открытого запуска владелец BeatFlow должен указать рабочий адрес поддержки в переменной BEATFLOW_SUPPORT_EMAIL.
          </p>
        )}
      </article>
      <footer className="mt-10 border-t border-line pt-5 text-sm text-zinc-500">
        <Link href="/privacy" className="mr-5 hover:text-white">Политика конфиденциальности</Link>
        <Link href="/about" className="hover:text-white">О BeatFlow</Link>
      </footer>
    </main>
  );
}
