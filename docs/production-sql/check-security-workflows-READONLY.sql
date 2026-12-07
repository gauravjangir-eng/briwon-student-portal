-- READ-ONLY check after step1 (security monitoring + workflows). Changes nothing.
select 'tables (should be 5)' as check, count(*)::text as value from information_schema.tables
 where table_schema = 'public' and table_name in ('security_events','app_error_logs','workflow_rules','workflow_runs','workflow_deliveries')
union all
select 'rls on (should be 5)', count(*)::text from pg_tables where schemaname = 'public' and rowsecurity
   and tablename in ('security_events','app_error_logs','workflow_rules','workflow_runs','workflow_deliveries')
union all
select 'workflows (should be 8)', count(*)::text from public.workflow_rules
union all
select 'workflows switched on', coalesce(string_agg(key, ', '), 'none') from public.workflow_rules where enabled
union all
select 'channels other than in_app (should be 0)', count(*)::text from public.workflow_rules where channel <> 'in_app'
union all
select 'workflow job', coalesce((select jobname from cron.job where jobname = 'briwon-workflows'), 'missing (pg_cron off: workflows only run with "Run now")')
union all
select 'old reminder job (should be gone)', coalesce((select jobname from cron.job where jobname = 'briwon-session-reminders'), 'gone')
union all
select 'trim job', coalesce((select jobname from cron.job where jobname = 'briwon-trim-monitoring'), 'missing');
