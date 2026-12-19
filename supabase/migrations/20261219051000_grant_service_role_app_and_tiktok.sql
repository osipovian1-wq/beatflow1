-- Server-only access for the service-role client. RLS remains enabled;
-- these grants are not given to anon or authenticated clients.
grant select, insert, update, delete on table
  public.app_settings,
  public.app_admins,
  public.tiktok_accounts,
  public.tiktok_posts
to service_role;
