-- Briwon Academy Portal — signed-out visitors (the `anon` role) get no table or function access
-- except what the two public pages need.
--
-- Why: tables added after 20261127000300 picked up Supabase's default grants to `anon`. Row Level
-- Security already returned nothing to signed-out visitors (every policy is `to authenticated`), so
-- no data was exposed, but one policy written without `to authenticated` would have opened a table
-- to the whole internet. This removes that second chance for a mistake.
--
-- Public pages keep working:
--   verify_certificate(uuid)            /verify/<token>
--   public_portfolio(text)              /p/<slug>
-- The join, referral and certificate-number forms run on the server with the service role.
--
-- Signed-in users (`authenticated`) and the server (`service_role`) keep exactly what they had:
-- every function that `anon` could run gets an explicit grant for them before PUBLIC is removed.

-- 1. Tables, views and sequences: nothing for anon.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- 2. Functions: anon only runs the two public ones.
do $$
declare
  f record;
  keep regprocedure[] := array[
    'public.verify_certificate(uuid)'::regprocedure,
    'public.public_portfolio(text)'::regprocedure
  ];
begin
  for f in
    select p.oid::regprocedure as proc, p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind in ('f', 'p')
      and has_function_privilege('anon', p.oid, 'execute')
      -- functions owned by extensions are left alone
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if f.proc = any (keep) then continue; end if;
    -- Keep signed-in users and the server working even if they only had it through PUBLIC.
    if has_function_privilege('authenticated', f.sig::regprocedure, 'execute') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

-- 3. Future tables, sequences and functions created by this role do not go to anon either.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
-- PUBLIC's default EXECUTE on functions is a global default, so it is revoked globally (for this
-- role only). New functions still go to authenticated and service_role through Supabase's own
-- per-schema defaults; a future public page must `grant execute ... to anon` explicitly.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

-- 4. Stop here (and keep nothing from this migration) if anything is still open to anon.
do $$
declare t text; f text;
begin
  select string_agg(distinct table_name, ', ') into t
  from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public';
  if t is not null then raise exception 'anon still has table access on: %', t; end if;

  select string_agg(p.oid::regprocedure::text, ', ') into f
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and p.oid not in ('public.verify_certificate(uuid)'::regprocedure, 'public.public_portfolio(text)'::regprocedure);
  if f is not null then raise exception 'anon can still run: %', f; end if;
end $$;
