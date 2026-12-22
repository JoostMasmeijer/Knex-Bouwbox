-- A harmless question anyone may ask, so the daily keep-awake job really reads
-- from the database (a health check of the login service does not).
create or replace function public.ping() returns timestamptz
  language sql stable security invoker set search_path = '' as $$ select pg_catalog.now() $$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
