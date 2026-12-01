-- =====================================================================
-- Test data in the LOCAL development database: which rows count as test
-- data. Used by scripts/test-data/test-data.mjs (report / cleanup).
--
-- Only rows matching these rules are ever touched. Demo seed data
-- (supabase/seed.sql: Aarav Sharma, FSWD-2026-A, …) and anything not
-- clearly labelled are left alone.
-- Temp tables live only for this database session.
-- =====================================================================

-- Test students: TEST-labelled, or created by the automated tests
create temp table t_students on commit drop as
  select id from public.students
  where full_name ilike 'TEST %' or full_name in ('Test Admission', 'Invite Check')
     or email ilike 'test.%@example.com' or email ilike 'invite.%@example.com';

create temp table t_courses on commit drop as select id from public.courses where name ilike 'TEST %' or code ilike 'TEST-%';
create temp table t_batches on commit drop as
  select id from public.batches where code ilike 'TEST-%' or name ilike 'TEST %' or course_id in (select id from t_courses);

-- Teaching records: TEST-labelled, in a TEST batch, or left by the automated tests
create temp table t_assignments on commit drop as
  select id from public.assignments
  where title ilike 'TEST %' or title ~ '^Policy (none|grace|always) -?\d+$' or batch_id in (select id from t_batches);
create temp table t_sessions on commit drop as
  select id from public.class_sessions where title ~* '^test( |$)' or title = 'Other' or batch_id in (select id from t_batches);
create temp table t_assessments on commit drop as
  select id from public.assessments where title ilike 'TEST %' or title in ('Quiz test', 'Mismatch') or batch_id in (select id from t_batches);
create temp table t_projects on commit drop as
  select id from public.projects where title ilike 'TEST %' or title in ('Team test project') or batch_id in (select id from t_batches);
create temp table t_leads on commit drop as
  select id from public.leads where full_name ilike 'TEST %' or full_name in ('Timeline Lead', 'Sneaky Lead');

create temp table t_enrollments on commit drop as
  select id from public.enrollments where student_id in (select id from t_students) or batch_id in (select id from t_batches);
create temp table t_fees on commit drop as
  select id from public.fees where student_id in (select id from t_students) or enrollment_id in (select id from t_enrollments);

-- Points earned from any of the above (including points given to demo students by test records)
create temp table t_points on commit drop as
  select id from public.points_transactions t
  where t.student_id in (select id from t_students)
     or (t.source_type = 'submission' and t.source_id in (select id::text from public.submissions where assignment_id in (select id from t_assignments)))
     or (t.source_type = 'assignment_missed' and split_part(t.source_id, ':', 1) in (select id::text from t_assignments))
     or (t.source_type = 'assessment_result' and t.source_id in (select id::text from public.assessment_results where assessment_id in (select id from t_assessments)))
     or (t.source_type = 'project_submission' and t.source_id in (select id::text from public.project_submissions where project_id in (select id from t_projects)))
     or (t.source_type = 'attendance' and split_part(t.source_id, ':', 1) in (select id::text from t_sessions))
     or (t.source_type = 'late_streak' and split_part(t.source_id, ':', 1) in (select id::text from t_batches))
     or t.reason ilike '%integration test%'
     -- points whose source record no longer exists (deleted test assessments / projects)
     or (t.source_type = 'submission' and not exists (select 1 from public.submissions x where x.id::text = t.source_id))
     or (t.source_type = 'assessment_result' and not exists (select 1 from public.assessment_results x where x.id::text = t.source_id))
     or (t.source_type = 'project_submission' and not exists (select 1 from public.project_submissions x where x.id::text = t.source_id));
-- plus the reversal rows that undo them (twice, for reversals of reversals)
insert into t_points select id from public.points_transactions where reverses_id in (select id from t_points) and id not in (select id from t_points);
insert into t_points select id from public.points_transactions where reverses_id in (select id from t_points) and id not in (select id from t_points);

-- Login accounts created only for tests (never the seed demo logins)
create temp table t_users on commit drop as
  select id from auth.users where email ilike 'invite.%@example.com' or email ilike 'test.%@example.com';

create temp table t_notifications on commit drop as
  select id from public.notifications
  where title ilike '%TEST %' or title ~ ': Policy (none|grace|always) ' or title ilike '%Quiz test%' or title ilike '%Team test project%'
     or recipient_id in (select id from t_users);
