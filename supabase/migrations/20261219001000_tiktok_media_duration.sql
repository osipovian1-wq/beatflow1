alter table public.beats
  add column if not exists tt_duration_sec double precision;

alter table public.tiktok_posts
  add column if not exists video_duration_sec double precision;
