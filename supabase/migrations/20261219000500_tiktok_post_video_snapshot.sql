alter table public.tiktok_posts
  add column if not exists video_path text,
  add column if not exists tt_version integer not null default 0;

