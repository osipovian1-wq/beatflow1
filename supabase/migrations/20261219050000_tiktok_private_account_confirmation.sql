alter table public.tiktok_posts
  add column if not exists private_account_confirmed boolean not null default false;
