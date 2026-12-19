-- TikTok Content Posting API: encrypted account tokens and per-release publication history.
create table if not exists public.tiktok_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  open_id text not null,
  display_name text,
  avatar_url text,
  access_token_enc text not null,
  refresh_token_enc text not null,
  scope text not null default '',
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tiktok_accounts enable row level security;

create table if not exists public.tiktok_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  beat_id uuid not null references public.beats(id) on delete cascade,
  publish_id text unique,
  status text not null default 'queued'
    check (status in ('queued','uploading','processing','published','failed')),
  caption text not null default '',
  privacy_level text not null
    check (privacy_level in ('PUBLIC_TO_EVERYONE','MUTUAL_FOLLOW_FRIENDS','FOLLOWER_OF_CREATOR','SELF_ONLY')),
  disable_comment boolean not null default false,
  disable_duet boolean not null default false,
  disable_stitch boolean not null default false,
  brand_content_toggle boolean not null default false,
  brand_organic_toggle boolean not null default false,
  fail_reason text,
  public_post_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

alter table public.tiktok_posts enable row level security;

create index if not exists tiktok_posts_user_created
  on public.tiktok_posts(user_id, created_at desc);
create index if not exists tiktok_posts_beat_created
  on public.tiktok_posts(beat_id, created_at desc);
create unique index if not exists tiktok_posts_one_active_per_beat
  on public.tiktok_posts(user_id, beat_id)
  where status in ('queued','uploading','processing');

create trigger tiktok_accounts_touch
  before update on public.tiktok_accounts
  for each row execute function public.touch_updated_at();
create trigger tiktok_posts_touch
  before update on public.tiktok_posts
  for each row execute function public.touch_updated_at();

-- No client policies: OAuth credentials and posting records are accessed only by server-side service-role code.
