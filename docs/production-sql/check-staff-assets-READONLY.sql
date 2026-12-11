-- READ-ONLY check after step1 (staff + assets). Changes nothing.
select 'tables (should be 5)' as check, count(*)::text as value from information_schema.tables
 where table_schema = 'public' and table_name in ('staff_profiles','staff_leave','assets','asset_assignments','asset_maintenance')
union all
select 'rls on (should be 5)', count(*)::text from pg_tables where schemaname = 'public' and rowsecurity
   and tablename in ('staff_profiles','staff_leave','assets','asset_assignments','asset_maintenance')
union all
select 'leave check in timetable (should be yes)', case when pg_get_functiondef('public.session_conflicts(uuid,uuid,uuid,text,timestamptz,timestamptz)'::regprocedure) like '%staff_leave%' then 'yes' else 'no' end
union all
select 'assets (should be 0 at first)', count(*)::text from public.assets;
