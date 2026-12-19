import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Политика конфиденциальности — BeatFlow',
  description: 'Как BeatFlow обрабатывает и защищает данные пользователей.',
};

export const dynamic = 'force-dynamic';

export default function PrivacyPage() {
  const operator = process.env.BEATFLOW_OPERATOR_NAME?.trim() || 'Владелец проекта BeatFlow';
  const supportEmail = process.env.BEATFLOW_SUPPORT_EMAIL?.trim();

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-5 py-10 sm:px-8">
      <Link href="/about" className="text-sm text-violet-300 hover:text-white">← BeatFlow</Link>
      <article className="prose prose-invert mt-8 max-w-none">
        <p className="text-xs uppercase tracking-widest text-zinc-500">Последнее обновление: 19 декабря 2026 года</p>
        <h1 className="text-3xl font-bold text-white">Политика конфиденциальности</h1>
        <p className="leading-7 text-zinc-300">
          Эта политика объясняет, какие данные обрабатывает BeatFlow, зачем они нужны и как
          используются при подготовке музыкальных релизов и публикации контента.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">1. Оператор и контакт</h2>
        <p className="leading-7 text-zinc-300">Оператор сервиса: <strong>{operator}</strong>.</p>
        {supportEmail ? (
          <p className="leading-7 text-zinc-300">По вопросам конфиденциальности: <a className="text-violet-300 underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p>
        ) : (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-6 text-amber-100">
            Публичный контакт оператора ещё не настроен. До открытого запуска владелец BeatFlow должен указать рабочий адрес поддержки в переменной BEATFLOW_SUPPORT_EMAIL.
          </p>
        )}

        <h2 className="mt-8 text-xl font-semibold text-white">2. Какие данные обрабатываются</h2>
        <ul className="list-disc space-y-2 pl-6 leading-7 text-zinc-300">
          <li>Данные аккаунта: адрес электронной почты и технический идентификатор пользователя, необходимые для входа.</li>
          <li>Материалы релизов: аудиофайлы, обложки, названия, описания, теги и пользовательские пресеты.</li>
          <li>Созданные материалы: вертикальные видео для TikTok, видео и миниатюры для YouTube, статусы и история действий.</li>
          <li>Данные подключённых площадок: идентификаторы аккаунтов, отображаемые имена и аватары, необходимые для показа подключённого канала.</li>
          <li>Технические данные: время запросов, статусы задач и сообщения об ошибках, необходимые для работы и диагностики сервиса.</li>
        </ul>

        <h2 className="mt-8 text-xl font-semibold text-white">3. Подключение YouTube и TikTok</h2>
        <p className="leading-7 text-zinc-300">
          Подключение выполняется через официальные OAuth-страницы Google и TikTok. BeatFlow не
          запрашивает и не хранит пароль от этих аккаунтов. Для YouTube используются разрешения,
          необходимые для загрузки видео и чтения сведений о канале. Для TikTok используются
          разрешения базового профиля и публикации видео.
        </p>
        <p className="leading-7 text-zinc-300">
          OAuth-токены хранятся на сервере в зашифрованном виде с использованием AES-256-GCM.
          Они не передаются в браузер. BeatFlow передаёт выбранный пользователем контент YouTube
          или TikTok только после его явного действия и подтверждения публикации.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">4. Для чего используются данные</h2>
        <ul className="list-disc space-y-2 pl-6 leading-7 text-zinc-300">
          <li>Создание и защита пользовательского аккаунта.</li>
          <li>Хранение загруженных материалов и создание видео.</li>
          <li>Подключение внешних площадок, отправка публикаций по запросу пользователя и проверка статуса.</li>
          <li>Отображение истории, поддержка пользователей, предотвращение повторных и ошибочных операций.</li>
          <li>Автоматическая очистка устаревших файлов для контроля использования хранилища.</li>
        </ul>

        <h2 className="mt-8 text-xl font-semibold text-white">5. Сторонние поставщики</h2>
        <p className="leading-7 text-zinc-300">
          Для работы сервиса используются Supabase (аутентификация, база данных и файловое
          хранилище), Render (размещение приложения и обработка задач), Google/YouTube и TikTok
          (только при подключении соответствующей площадки). Эти поставщики обрабатывают данные
          в соответствии со своими условиями и политиками конфиденциальности.
        </p>
        <p className="leading-7 text-zinc-300">
          BeatFlow не продаёт персональные данные. Данные передаются сторонним площадкам только
          в объёме, необходимом для запрошенной пользователем функции.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">6. Файлы cookie</h2>
        <p className="leading-7 text-zinc-300">
          Используются технические cookie для поддержания сессии входа и защиты OAuth-подключений
          от подделки запросов. Они необходимы для работы авторизации.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">7. Хранение и удаление</h2>
        <p className="leading-7 text-zinc-300">
          При включённой автоочистке стандартные сроки составляют: 30 дней для готовых TikTok-видео,
          180 дней для исходных аудиофайлов и 180 дней для записей истории. Настройки могут
          изменяться оператором. Некоторые файлы могут быть удалены раньше после завершения
          распространения релиза, если пользователь скачал TikTok-видео и публикация на YouTube
          завершилась успешно. Временные файлы обработки удаляются после завершения задачи.
        </p>
        <p className="leading-7 text-zinc-300">
          Пользователь может отключить подключение YouTube или TikTok в настройках BeatFlow.
          Для запроса на доступ, исправление или удаление персональных данных, включая запрос
          на удаление аккаунта, используйте контакт оператора, указанный выше. Удаление токена
          из BeatFlow не удаляет уже опубликованные видео с внешней площадки.
        </p>

        <p className="leading-7 text-zinc-300">
          Подробная инструкция по отключению интеграций и запросу удаления аккаунта опубликована
          на отдельной странице <a className="text-violet-300 underline" href="/data-deletion">Удаление данных</a>.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">8. Защита данных</h2>
        <p className="leading-7 text-zinc-300">
          Доступ к пользовательским материалам ограничивается аккаунтом владельца и серверными
          операциями. Файловые бакеты закрыты; для выдачи файлов используются временные подписанные
          ссылки. OAuth-токены шифруются на сервере. Ни один способ передачи или хранения данных
          не может гарантировать абсолютную безопасность.
        </p>

        <h2 className="mt-8 text-xl font-semibold text-white">9. Изменения политики</h2>
        <p className="leading-7 text-zinc-300">
          Политика может обновляться при изменении функций, поставщиков или требований закона.
          Актуальная версия всегда публикуется на этой странице с датой последнего обновления.
        </p>
      </article>
      <footer className="mt-10 border-t border-line pt-5 text-sm text-zinc-500">
        <Link href="/terms" className="mr-5 hover:text-white">Условия использования</Link>
        <Link href="/about" className="hover:text-white">О BeatFlow</Link>
      </footer>
    </main>
  );
}
