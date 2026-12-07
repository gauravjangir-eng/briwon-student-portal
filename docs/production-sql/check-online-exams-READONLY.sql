-- READ-ONLY check after step1 (online exams). Changes nothing.
select 'tables (should be 5)' as check, count(*)::text as value from information_schema.tables
 where table_schema = 'public' and table_name in ('exam_questions_bank','exams','exam_paper','exam_attempts','exam_answers')
union all
select 'rls on (should be 5)', count(*)::text from pg_tables where schemaname = 'public' and rowsecurity
   and tablename in ('exam_questions_bank','exams','exam_paper','exam_attempts','exam_answers')
union all
select 'student RPCs (should be 5)', count(*)::text from pg_proc where pronamespace = 'public'::regnamespace
   and proname in ('start_exam_attempt','exam_attempt_paper','save_exam_answer','submit_exam_attempt','my_exam_attempts')
union all
select 'auto-submit job', coalesce((select jobname from cron.job where jobname = 'briwon-exam-autosubmit'), 'missing (pg_cron off: expired attempts submit when the student reopens the exam)');
