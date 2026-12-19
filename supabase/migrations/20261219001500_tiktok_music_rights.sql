alter table public.tiktok_posts
  add column if not exists music_rights_confirmed boolean not null default false;
