-- The free-tier retention job deletes old history rows using the service-role client.
grant select, insert, delete on table public.history to service_role;
