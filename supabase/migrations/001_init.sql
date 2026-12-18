-- BeatFlow: схема БД, RLS и приватные бакеты хранения

create extension if not exists "pgcrypto";

-- ───────── Пресеты ─────────
create table public.presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  title_template text not null default '',
  description text not null default '',
  cover_path text,
  bpm int,
  musical_key text,
  genre text,
  tags text[] not null default '{}',
  social_links jsonb not null default '{}'::jsonb,
  contact_info text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────── Биты ─────────
create table public.beats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  preset_id uuid references public.presets(id) on delete set null,
  title text not null,
  description text not null default '',
  bpm int,
  musical_key text,
  genre text,
  tags text[] not null default '{}',
  social_links jsonb not null default '{}'::jsonb,
  contact_info text not null default '',
  audio_path text not null,
  audio_name text not null,
  audio_size bigint not null,
  audio_duration real,
  cover_path text not null,

  -- YouTube
  yt_method text check (yt_method in ('youtube_api', 'tunetotube_manual')),
  yt_status text not null default 'idle'
    check (yt_status in ('idle','pending','preparing','uploading','processing','published','error')),
  yt_video_id text,
  yt_url text,
  yt_error text,
  yt_started_at timestamptz,
  yt_finished_at timestamptz,

  -- TikTok
  tt_status text not null default 'idle'
    check (tt_status in ('idle','pending','rendering','ready','error')),
  tt_video_path text,
  tt_settings jsonb not null default '{}'::jsonb,
  tt_error text,
  tt_version int not null default 0,
  tt_created_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index beats_user_created on public.beats(user_id, created_at desc);

-- ───────── История действий ─────────
create table public.history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  beat_id uuid references public.beats(id) on delete cascade,
  event text not null,
  message text not null default '',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index history_user_created on public.history(user_id, created_at desc);
create index history_beat on public.history(beat_id, created_at);

-- ───────── YouTube-токены (шифруются на сервере, клиенту недоступны) ─────────
create table public.youtube_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel_id text,
  channel_title text,
  refresh_token_enc text not null,
  scope text,
  connected_at timestamptz not null default now()
);

-- ───────── updated_at ─────────
create or replace function public.touch_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end; $$ language plpgsql;

create trigger presets_touch before update on public.presets
  for each row execute function public.touch_updated_at();
create trigger beats_touch before update on public.beats
  for each row execute function public.touch_updated_at();

-- ───────── RLS ─────────
alter table public.presets enable row level security;
alter table public.beats enable row level security;
alter table public.history enable row level security;
alter table public.youtube_accounts enable row level security;

create policy presets_own on public.presets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Биты создаёт и удаляет только сервер после проверки загруженных файлов.
-- Клиенту доступны чтение и изменение только пользовательских метаданных (см. guard-триггер ниже).
create policy beats_read_own on public.beats
  for select using (auth.uid() = user_id);
create policy beats_update_own on public.beats
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Историю пишет только сервер; клиент может только читать свои события.
create policy history_read_own on public.history
  for select using (auth.uid() = user_id);

-- youtube_accounts: политик для клиента нет вообще — доступ только через service role на сервере.
-- (RLS включён, политик нет => anon/authenticated ничего не видят.)

-- Клиент не должен сам менять файлы, статусы, настройки рендера или публикации — только сервер (service role).
-- Разрешаем пользователю обновлять лишь название/описание/BPM/тональность/жанр/теги/ссылки/контакты через триггер-проверку.
create or replace function public.guard_beat_server_fields() returns trigger as $$
begin
  if auth.role() = 'service_role' then return new; end if;
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.preset_id is distinct from old.preset_id
     or new.audio_path is distinct from old.audio_path
     or new.audio_name is distinct from old.audio_name
     or new.audio_size is distinct from old.audio_size
     or new.audio_duration is distinct from old.audio_duration
     or new.cover_path is distinct from old.cover_path
     or new.yt_status is distinct from old.yt_status
     or new.yt_video_id is distinct from old.yt_video_id
     or new.yt_url is distinct from old.yt_url
     or new.yt_error is distinct from old.yt_error
     or new.yt_method is distinct from old.yt_method
     or new.yt_started_at is distinct from old.yt_started_at
     or new.yt_finished_at is distinct from old.yt_finished_at
     or new.tt_status is distinct from old.tt_status
     or new.tt_video_path is distinct from old.tt_video_path
     or new.tt_settings is distinct from old.tt_settings
     or new.tt_error is distinct from old.tt_error
     or new.tt_version is distinct from old.tt_version
     or new.tt_created_at is distinct from old.tt_created_at
     or new.created_at is distinct from old.created_at then
    raise exception 'Эти поля меняет только сервер';
  end if;
  return new;
end; $$ language plpgsql;

create trigger beats_guard before update on public.beats
  for each row execute function public.guard_beat_server_fields();

-- ───────── Storage: приватные бакеты ─────────
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('audio',  'audio',  false, 209715200),   -- 200 MB
  ('covers', 'covers', false, 15728640),    -- 15 MB
  ('videos', 'videos', false, 524288000)    -- 500 MB
on conflict (id) do nothing;

-- Путь файла всегда начинается с {user_id}/ — пользователь видит только свою папку.
create policy "audio own" on storage.objects for all
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "covers own" on storage.objects for all
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Видео создаёт сервер; пользователь может только читать своё (через signed URL).
create policy "videos read own" on storage.objects for select
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
