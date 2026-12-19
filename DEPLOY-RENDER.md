# Публикация BeatFlow на Render

В репозитории уже есть `Dockerfile` с FFmpeg и `render.yaml` для Render Blueprint.

## Что нужно заранее

1. Аккаунт Render.
2. GitHub-репозиторий с содержимым этой папки `beatflow/` (не загружайте `.env.local` и секреты).
3. Проект Supabase. Для этого проекта схема и приватные бакеты уже созданы.
4. Нужен только серверный secret key Supabase из Project Settings → API Keys; вводите его только в Render, не в GitHub и не в чат. Публичный URL и publishable key уже прописаны в Blueprint.

## Деплой

1. Откройте Render Dashboard → **New** → **Blueprint**.
2. Подключите GitHub и выберите репозиторий BeatFlow.
3. Render найдёт `render.yaml`. Проверьте сервис `beatflow` и нажмите Apply.
4. В Blueprint уже прописаны URL проекта и публичный publishable key. При создании сервиса добавьте только `SUPABASE_SECRET_KEY` — серверный secret key из Supabase → Project Settings → API Keys. Вводите его только в Render, не в GitHub и не в чат.
5. `TOKEN_ENCRYPTION_KEY` Render сгенерирует автоматически. Публичный URL сайт получает из `RENDER_EXTERNAL_URL`.
6. Дождитесь статуса **Live** и откройте адрес `https://...onrender.com`.
7. В Supabase → Authentication → URL Configuration добавьте публичный адрес Render в **Site URL** и Redirect URLs. Для локального теста можно оставить `http://localhost:3000` дополнительным redirect URL.
8. В Supabase → Authentication → Providers включите Email. Для первого теста можно отключить подтверждение email.

## TikTok Direct Post (необязательно)

1. Создайте приложение в TikTok for Developers, добавьте Login Kit и Content Posting API, включите Direct Post и запросите scopes `user.info.basic` и `video.publish`.
2. В настройках Login Kit добавьте точный Redirect URI: `https://ВАШ-ДОМЕН/api/tiktok/callback`.
3. Добавьте в Render `TIKTOK_CLIENT_KEY` и `TIKTOK_CLIENT_SECRET`. Не добавляйте секреты в GitHub или клиентский код.
4. В Render оставьте `TIKTOK_CONTENT_POSTING_AUDITED=false`, пока TikTok не подтвердит аудит.
5. В TikTok Developer Portal откройте Manage URL properties и подтвердите URL prefix `https://ВАШ-ДОМЕН/api/tiktok/media/`. Скопируйте точные имя и содержимое verification-файла в Render как `TIKTOK_URL_VERIFICATION_FILENAME` и `TIKTOK_URL_VERIFICATION_CONTENT`.
6. Укажите публичные страницы сайта: `/about`, `/terms`, `/privacy` и `/data-deletion`. В Render задайте реальные `BEATFLOW_OPERATOR_NAME` и `BEATFLOW_SUPPORT_EMAIL`. Подтвердите URL properties для сайта, Terms и Privacy, если это требуется настройками вашего приложения.
7. Для аудита запишите короткое демо полного пользовательского сценария: авторизация TikTok, предпросмотр готового видео, редактирование подписи, выбор доступной приватности, явное подтверждение и проверка статуса.

До прохождения аудита TikTok ограничивает Direct Post приватным режимом `SELF_ONLY`. Нельзя включать публичную публикацию вручную до официального одобрения аудита. Приложение должно быть реальным инструментом для независимых авторов и их оригинального контента, а не только приватным загрузчиком для аккаунтов владельца или его команды. Не добавляйте в ролики логотипы, водяные знаки или рекламные вставки BeatFlow.

## YouTube OAuth (необязательно)

Чтобы включить автоматическую публикацию на YouTube, создайте OAuth client типа Web application в Google Cloud, включите YouTube Data API v3 и добавьте redirect URI:

`https://ВАШ-ДОМЕН.onrender.com/api/youtube/callback`

Затем добавьте в Render переменные `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` и выполните redeploy.

## Важно про тариф

В Blueprint выбран бесплатный тариф только для первичной проверки. Бесплатные web services Render засыпают после периода бездействия, а их ресурсы ограничены; для постоянной работы и рендеринга видео нужен платный compute. Render показывает стоимость до подтверждения создания/изменения сервиса. Не подтверждайте платный тариф, пока не проверите цену в своём аккаунте.

Аудио, обложки и видео хранятся в приватном Supabase Storage, поэтому локальный диск Render для пользовательских файлов не используется.

## Проверка

После запуска откройте `/api/health`. Ответ `{"ok":true,...}` означает, что веб-процесс доступен. Поле `configured` должно быть `true`, если все три ключа Supabase заполнены.
