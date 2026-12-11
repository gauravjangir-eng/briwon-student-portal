-- =====================================================================
-- Performance: security checks run once per query, not once per row.
--
-- 20261127001400_rls_performance.sql rewrote the policies of that time
-- so helpers such as is_admin() and my_student_id() are wrapped as
-- (select fn()), which Postgres runs once per statement. Policies added
-- later (file storage, referrals, library, portfolio, staff, assets,
-- exams, gamification, ...) call the helpers directly again, so Postgres
-- runs them for every row it checks. Example on a local copy with 6,000
-- stored files: listing a student's own files took ~750 ms.
--
-- This rewrites every policy in the public and storage schemas that
-- still calls one of these zero-argument helpers directly, wrapping the
-- call as (SELECT fn()). The helpers take no arguments, so the answer is
-- the same for every row: who can see or change what stays exactly the
-- same. Policies are changed in place (ALTER POLICY), none is added or
-- removed, and policies that are already wrapped are left alone, so
-- running this again changes nothing.
-- =====================================================================

do $$
declare
  p record;
  -- A direct call: the helper name not already preceded by "SELECT " (the wrapped form).
  scalar_fns constant text :=
    '(?<!SELECT )\m((?:public\.)?(?:is_admin|is_staff|my_role|my_student_id|my_trainer_id)|auth\.uid|auth\.jwt|auth\.role)\(\)';
  -- Helpers that return a list (uuid[]): the cast keeps "= ANY (...)" reading it as one array.
  array_fns constant text :=
    '(?<!SELECT )\m((?:public\.)?(?:my_batch_ids|my_taught_student_ids|my_enrolled_batch_ids))\(\)';
  pattern constant text := scalar_fns || '|' || array_fns;
  new_using text;
  new_check text;
  sql text;
  changed int := 0;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (coalesce(qual, '') ~ pattern or coalesce(with_check, '') ~ pattern)
  loop
    new_using := regexp_replace(regexp_replace(p.qual, array_fns, '(SELECT \1())::uuid[]', 'g'), scalar_fns, '(SELECT \1())', 'g');
    new_check := regexp_replace(regexp_replace(p.with_check, array_fns, '(SELECT \1())::uuid[]', 'g'), scalar_fns, '(SELECT \1())', 'g');
    sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_using is not null then sql := sql || format(' using (%s)', new_using); end if;
    if new_check is not null then sql := sql || format(' with check (%s)', new_check); end if;
    execute sql;
    changed := changed + 1;
  end loop;
  raise notice 'Security checks rewritten to run once per query: % policies', changed;
end
$$;

