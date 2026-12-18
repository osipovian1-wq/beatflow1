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

## YouTube OAuth (необязательно)

Чтобы включить автоматическую публикацию на YouTube, создайте OAuth client типа Web application в Google Cloud, включите YouTube Data API v3 и добавьте redirect URI:

`https://ВАШ-ДОМЕН.onrender.com/api/youtube/callback`

Затем добавьте в Render переменные `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` и выполните redeploy.

## Важно про тариф

В Blueprint выбран бесплатный тариф только для первичной проверки. Бесплатные web services Render засыпают после периода бездействия, а их ресурсы ограничены; для постоянной работы и рендеринга видео нужен платный compute. Render показывает стоимость до подтверждения создания/изменения сервиса. Не подтверждайте платный тариф, пока не проверите цену в своём аккаунте.

Аудио, обложки и видео хранятся в приватном Supabase Storage, поэтому локальный диск Render для пользовательских файлов не используется.

## Проверка

После запуска откройте `/api/health`. Ответ `{"ok":true,...}` означает, что веб-процесс доступен. Поле `configured` должно быть `true`, если все три ключа Supabase заполнены.
