-- =====================================================================
-- Table privileges for the API roles.
--
-- Earlier migrations relied on Supabase's default privileges to give the
-- `authenticated` role access to new tables. Newer hosted projects no
-- longer grant that automatically, so every read by a signed-in user
-- failed with "permission denied for table …" (42501) before RLS was even
-- checked. That is why sign-in reported the profile as unreadable.
--
-- This only adds table privileges. Row Level Security stays enabled on
-- every table and still decides which rows each user can see or change.
-- `anon` gets nothing (public pages use security-definer functions).
-- Safe to run more than once.
-- =====================================================================

-- Guard: refuse to finish if any table in public is missing Row Level Security.
do $$
declare t text;
begin
  select string_agg(tablename, ', ') into t from pg_tables where schemaname = 'public' and not rowsecurity;
  if t is not null then
    raise exception 'Row Level Security is off on: %. Not granting access.', t;
  end if;
end $$;

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tables and sequences created by later migrations get the same privileges.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
