-- READ-ONLY check after step1 (gamification). Changes nothing.
select 'tables (should be 3)' as check, count(*)::text as value from information_schema.tables
 where table_schema = 'public' and table_name in ('badges','student_badges','gamification_prefs')
union all
select 'rls on (should be 3)', count(*)::text from pg_tables where schemaname = 'public' and rowsecurity and tablename in ('badges','student_badges','gamification_prefs')
union all
select 'badges defined (should be 6)', count(*)::text from public.badges
union all
select 'badges switched on (should be 0 at first)', count(*)::text from public.badges where enabled
union all
select 'badge job', coalesce((select jobname from cron.job where jobname = 'briwon-badges'), 'missing (pg_cron off: use "Award now")');
