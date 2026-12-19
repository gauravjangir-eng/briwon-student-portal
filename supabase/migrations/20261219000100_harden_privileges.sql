-- =====================================================================
-- Security hardening: least privilege for the API roles.
--
-- Found in the 19 Dec 2026 review (see SECURITY_AUDIT.md):
--
-- 1. `anon` (anyone holding the public key, no sign-in) still had every
--    table privilege, including TRUNCATE, on the ~50 tables created after
--    20261201000100. Row Level Security blocked the rows, so nothing leaked,
--    but TRUNCATE is not checked by RLS and the portal never needs anon
--    table access (public pages use security-definer functions or the
--    server's service role). Now: anon has no table or sequence access.
-- 2. `authenticated` had TRUNCATE / REFERENCES / TRIGGER on most tables.
--    Signed-in users only ever need select/insert/update/delete (RLS then
--    decides the rows). TRUNCATE in particular ignores RLS.
-- 3. 93 security-definer functions (helpers and admin RPCs) were callable
--    by anon. Each checks the caller itself, but anon now gets only the two
--    functions public pages use: verify_certificate and public_portfolio.
--    Signed-in users keep exactly the functions they could call before.
-- 4. A student or mentor could clear their own `must_change_password`
--    flag with a direct API call and skip choosing their own password
--    after an admin generated one. Now only an admin or the server
--    (service role, after the password really changed) can clear it.
--
-- Safe to run more than once. Changes privileges and adds one trigger;
-- no data is changed.
--
-- Rollback (only if something that worked before now says "permission
-- denied"; ask first):
--   grant execute on function public.<name>(<args>) to anon;   -- per function
--   drop trigger if exists profiles_password_flag_guard on public.profiles;
--   drop function if exists public.profiles_password_flag_guard();
-- =====================================================================

-- 1. anon: no tables, sequences or functions by default ----------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- 2. authenticated: only the four row-level privileges --------------------
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

-- 3. Functions -------------------------------------------------------------
-- Keep what signed-in users and the server could call, by granting it to them
-- by name, before taking away the blanket PUBLIC grant (which anon inherited).
do $$
declare
  f record;
  kept int := 0;
begin
  for f in
    select p.oid::regprocedure as sig,
           has_function_privilege('authenticated', p.oid, 'execute') as auth_ok,
           has_function_privilege('service_role', p.oid, 'execute') as service_ok
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where n.nspname = 'public' and d.objid is null  -- skip functions owned by extensions
  loop
    if f.auth_ok then execute format('grant execute on function %s to authenticated', f.sig); kept := kept + 1; end if;
    if f.service_ok then execute format('grant execute on function %s to service_role', f.sig); end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
  raise notice 'Functions kept for signed-in users: %', kept;
end
$$;

-- Public pages (no sign-in): certificate QR check and public portfolio.
grant execute on function public.verify_certificate(uuid) to anon;
grant execute on function public.public_portfolio(text) to anon;

-- Functions added by later migrations: signed-in users and the server only.
alter default privileges in schema public grant execute on functions to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public;

-- 4. must_change_password can only be cleared by an admin or the server --
create or replace function public.profiles_password_flag_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.must_change_password is distinct from old.must_change_password
     and not public.is_service_call()
     and not public.is_admin() then
    raise exception 'Choose a new password on the Set password page' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke execute on function public.profiles_password_flag_guard() from public, anon, authenticated;

drop trigger if exists profiles_password_flag_guard on public.profiles;
create trigger profiles_password_flag_guard
  before update of must_change_password on public.profiles
  for each row execute function public.profiles_password_flag_guard();

-- Check: refuse to finish if anon can still touch a table, or call anything else.
do $$
declare bad text;
begin
  select string_agg(distinct table_name, ', ') into bad
  from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public';
  if bad is not null then raise exception 'anon still has table access on: %', bad; end if;

  select string_agg(p.proname, ', ') into bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
  where n.nspname = 'public' and d.objid is null
    and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('verify_certificate', 'public_portfolio');
  if bad is not null then raise exception 'anon can still call: %', bad; end if;
end
$$;
