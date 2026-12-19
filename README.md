# BeatFlow — выпуск битов в несколько кликов

Загружаете бит → выбираете пресет → публикуете на YouTube и получаете TikTok-видео 9:16 (1080×1920, до 35 секунд; короткий трек можно дополнить тишиной).

**Стек:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · Framer Motion · Supabase (Auth, Postgres, Storage) · FFmpeg · YouTube Data API v3.

## Что реально работает

| Функция | Как сделано |
|---|---|
| Вход, личный кабинет | Supabase Auth (почта + пароль), RLS на всех таблицах |
| Загрузка MP3/WAV/FLAC/M4A | Прямо из браузера в приватный бакет `audio`; сервер проверяет сигнатуру файла и читает дорожку через `ffprobe` |
| Обложка PNG/JPG/WEBP | Проверка сигнатуры, нормализация в JPEG через `sharp`, бакет `covers` |
| Пресеты | Таблица `presets` (с обложкой в хранилище): создание, правка, удаление, выбор при загрузке; правки в конкретном бите пресет не меняют |
| TikTok-видео | FFmpeg: размытый фон из обложки + обложка целиком по центру (ничего не обрезается), эффект зума/сдвига, название поверх, первые 35 с звука, H.264 + AAC, `+faststart` |
| Публикация на YouTube | **YouTube Data API v3** + OAuth 2.0: сервер собирает видео 1920×1080 (обложка + полный трек), загружает, ставит миниатюру, отслеживает обработку |
| TuneToTube | См. ниже — у сервиса нет API, поэтому только ручной сценарий |
| История | Таблица `history`: загрузка, оформление, старт и результат публикации, создание видео |
| Хранилище и автоочистка | Страница `/storage`: общий объём Storage по всем бакетам, свободное место из квоты Free 1 GB, предупреждения на 80%/95%, глобальный переключатель автоочистки и ручной запуск только для администратора |
| Защита от двойной публикации | Атомарный «захват» статуса в БД: второй запрос получает 409; повторная публикация уже опубликованного бита требует явного подтверждения |

Статусы нигде не имитируются: всё, что видит пользователь, записано сервером в БД по факту выполнения шага.

## TikTok Direct Post API

- Users connect their TikTok account from Settings through TikTok Login Kit.
- The release page provides preview, caption, creator-supported privacy options, interaction toggles, commercial-content disclosure, and explicit music-rights confirmation.
- A post is sent only after the user presses the confirmation button.
- TikTok access and refresh tokens are encrypted server-side using `TOKEN_ENCRYPTION_KEY`.
- Create a TikTok Developer app, add the Content Posting API product, enable Login Kit and the `video.publish` scope, and register the exact redirect URI `https://YOUR-DOMAIN/api/tiktok/callback`.
- Add Render secrets `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`.
- Until TikTok approves the Content Posting API audit, BeatFlow enforces `SELF_ONLY`. TikTok also requires the test creator account to be private. Keep `TIKTOK_CONTENT_POSTING_AUDITED=false` until approval.
- After approval, set `TIKTOK_CONTENT_POSTING_AUDITED=true` in Render to expose the privacy options returned by TikTok.
- TikTok may reject publishing for apps or creators that have not been approved for the required scopes and posting flow.

## TuneToTube: честно

У TuneToTube (tunestotube.com) нет публичного API; в FAQ и условиях сервиса автоматизация не описана — только веб-форма. Поэтому сайт **не пытается** имитировать API или автоматизировать форму. Вместо этого кнопка «Подготовить материалы для TuneToTube» даёт название, описание, теги, ссылки на аудио и обложку и кнопку перехода на сайт. После публикации вы вставляете ссылку на видео, и только тогда статус становится «Опубликовано» (помечается как «вручную»). Бесплатный тариф TuneToTube принимает только MP3.

Автоматическая публикация — через YouTube API.

## Запуск

Нужны Node.js 22.6+ и FFmpeg (`ffmpeg`, `ffprobe` в PATH; шрифт DejaVu/Noto/Liberation для текста на видео).

```bash
npm install
cp .env.example .env.local   # заполнить, см. ниже
npm run test:ffmpeg:smoke    # быстрая проверка FFmpeg (2 секунды)
npm run test:ffmpeg          # расширенная проверка четырёх сценариев рендера
npm run dev
```

Если Supabase ещё не подключён, приложение откроет страницу входа с подсказкой по настройке, а не упадёт с ошибкой конфигурации. Для сборки и проверки кода используйте `npm run check` и `npm run build`.

### 1. Supabase

1. Создайте проект на supabase.com.
2. В SQL Editor выполните `supabase/migrations/001_init.sql` (таблицы, RLS, триггер-защита серверных полей, приватные бакеты `audio`, `covers`, `videos`).
3. Authentication → Providers: включите Email (для быстрого теста можно отключить подтверждение почты).
4. Скопируйте Project URL и publishable key в `.env.local`, а secret key — в `SUPABASE_SECRET_KEY`. Secret key используется только на сервере.
5. **Лимит размера файла.** В Storage → Settings глобальный лимит зависит от тарифа (на Free — 50 МБ). Бакет `audio` настроен на 200 МБ, но реальный предел — меньшее из двух. Для WAV на Free-плане поднимите лимит или переходите на платный.

### 2. YouTube (Google Cloud)

1. console.cloud.google.com → создайте проект → включите **YouTube Data API v3**.
2. OAuth consent screen: тип External, добавьте scopes `youtube.upload` и `youtube.readonly`, добавьте себя в Test users.
3. Credentials → OAuth client ID → Web application. Authorized redirect URI: `http://localhost:3000/api/youtube/callback` (и боевой адрес).
4. `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` — в `.env.local`.
5. `TOKEN_ENCRYPTION_KEY`: `openssl rand -base64 32`. Refresh-токены хранятся в БД только в зашифрованном виде (AES-256-GCM) и недоступны клиенту.

**Ограничения Google, о которых нужно знать:**
- Квота по умолчанию — 10 000 единиц в сутки, одна загрузка стоит 1600, то есть примерно 6 видео в сутки. Увеличение запрашивается в Google Cloud.
- Видео, загруженные через API проектом, не прошедшим аудит Google, YouTube может принудительно делать закрытыми (private). Для публичных релизов через API пройдите аудит API-проекта; пока этого нет — ставьте доступ «по ссылке/закрытое» и меняйте его в YouTube Studio.
- Пользовательские миниатюры принимаются только подтверждённым каналом; если нет, видео всё равно загрузится, а в истории будет пометка.

### 3. Деплой

Приложению нужен **долгоживущий Node-процесс с FFmpeg** (рендер и загрузка идут после ответа на запрос через `after()`), поэтому serverless-платформы с коротким тайм-аутом не подходят. Готов `Dockerfile`:

```bash
docker build -t beatflow \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=... \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
  --build-arg NEXT_PUBLIC_SITE_URL=https://your.domain .
docker run -p 3000:3000 --env-file .env.local beatflow
```

## Быстрый деплой на Render

Для публикации по публичной ссылке используйте `render.yaml` и инструкцию [`DEPLOY-RENDER.md`](./DEPLOY-RENDER.md). Сервис запускается из Dockerfile с FFmpeg; для базы и приватного хранения файлов по-прежнему нужен проект Supabase.

## Безопасность

- Ключи (`SUPABASE_SECRET_KEY`, Google, ключ шифрования) только на сервере.
- Все бакеты приватные; файлы отдаются подписанными ссылками (5 минут на скачивание, 1 час на предпросмотр).
- RLS: пользователь видит только свои строки и файлы своей папки `{user_id}/`. Биты создаёт/удаляет сервер, историю пишет сервер; триггер в БД блокирует клиентское изменение файлов, настроек рендера и статусов публикации.
- Сервер не доверяет расширению и MIME: проверяются сигнатуры файлов и читаемость аудиодорожки.
- OAuth `state` проверяется через httpOnly-куку.

## Что не реализовано / ограничения

- Правка названия и описания в BeatFlow **не обновляет** уже опубликованное видео на YouTube.
- Очередь задач — в памяти процесса. Если сервер перезапустить во время рендера или публикации, бит остаётся в промежуточном статусе; через 15 минут (рендер) или 30 минут (YouTube) его можно запустить снова.
- Прямой публикации в TikTok нет (только готовый MP4 для скачивания).
- Загрузка файла в хранилище идёт одним запросом без полосы прогресса.

## Структура

```
app/            страницы и API (api/beats, api/youtube, api/storage)
components/     интерфейс (мастер загрузки, пресеты, панели YouTube/TikTok)
lib/tiktok-video.ts   сборка команды FFmpeg 1080×1920 / 35 с
lib/youtube.ts        OAuth, загрузка, проверка обработки, понятные ошибки
lib/jobs.ts           фоновые задачи + атомарный захват статуса
supabase/migrations/  схема БД, RLS, бакеты
scripts/test-ffmpeg*.mjs  быстрая и расширенная проверка рендера
```
