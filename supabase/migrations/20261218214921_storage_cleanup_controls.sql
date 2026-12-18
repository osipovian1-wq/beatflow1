create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
alter table public.app_admins enable row level security;

insert into public.app_settings (key, value)
values ('auto_cleanup_enabled', 'true'::jsonb)
on conflict (key) do nothing;

-- Add the first administrator separately in the Supabase SQL editor.
-- Keep user identifiers out of source control.
