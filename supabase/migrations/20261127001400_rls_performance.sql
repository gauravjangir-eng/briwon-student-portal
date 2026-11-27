-- =====================================================================
-- Performance: Row Level Security evaluated once per query, not per row.
--
-- Policies called helper functions such as is_admin(), my_student_id()
-- and can_manage_batch(batch_id) directly. Postgres then ran them for
-- every row it checked (each one a small query of its own), which made
-- lists like a trainer's sessions or 30 days of attendance take 100+ ms
-- with only a few hundred rows, growing with the data.
--
-- Same rules, faster form:
--  * zero-argument helpers are wrapped as (select fn()) so Postgres runs
--    them once per statement;
--  * "is this my batch / my student" checks compare against a list that
--    is built once per statement (my_batch_ids() etc.).
-- Only USING / WITH CHECK expressions change; no policy is added or
-- removed, and who can see or change what stays exactly the same.
-- =====================================================================

-- Batches the signed-in trainer teaches (empty for everyone else).
create or replace function public.my_batch_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(batch_id), '{}') from public.batch_trainers where trainer_id = public.my_trainer_id();
$$;

-- Students in those batches (active or completed enrollments), as trainer_teaches_student() checks.
create or replace function public.my_taught_student_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct e.student_id), '{}')
  from public.enrollments e join public.batch_trainers bt on bt.batch_id = e.batch_id
  where e.status in ('active', 'completed') and bt.trainer_id = public.my_trainer_id();
$$;

-- Batches the signed-in student is enrolled in (active or completed), as student_in_batch() checks.
create or replace function public.my_enrolled_batch_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(batch_id), '{}') from public.enrollments
  where student_id = public.my_student_id() and status in ('active', 'completed');
$$;

revoke execute on function public.my_batch_ids() from public, anon;
revoke execute on function public.my_taught_student_ids() from public, anon;
revoke execute on function public.my_enrolled_batch_ids() from public, anon;
grant execute on function public.my_batch_ids(), public.my_taught_student_ids(), public.my_enrolled_batch_ids() to authenticated;

alter policy settings_update on public.academy_settings
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy settings_history_select on public.academy_settings_history
  using (( SELECT is_admin() AS is_admin));

alter policy announcements_delete on public.announcements
  using ((( SELECT is_admin() AS is_admin) OR (created_by = ( SELECT auth.uid() AS uid))));

alter policy announcements_insert on public.announcements
  with check (((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT is_admin() AS is_admin) OR ((audience = 'batch'::text) AND (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))));

alter policy announcements_select on public.announcements
  using ((( SELECT is_admin() AS is_admin) OR (created_by = ( SELECT auth.uid() AS uid)) OR ((published_at <= now()) AND ((expires_at IS NULL) OR (expires_at > now())) AND ((audience = 'all'::text) OR ((audience = 'students'::text) AND (( SELECT my_role() AS my_role) = 'student'::text)) OR ((audience = 'trainers'::text) AND (( SELECT my_role() AS my_role) = 'trainer'::text)) OR ((audience = 'batch'::text) AND ((batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[])) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy announcements_update on public.announcements
  using ((( SELECT is_admin() AS is_admin) OR (created_by = ( SELECT auth.uid() AS uid))))
  with check ((( SELECT is_admin() AS is_admin) OR (created_by = ( SELECT auth.uid() AS uid))));

alter policy assessment_result_history_select on public.assessment_result_history
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM assessments a
  WHERE ((a.id = assessment_result_history.assessment_id) AND (( SELECT is_admin() AS is_admin) OR (a.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy assessment_results_select on public.assessment_results
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM assessments a
  WHERE ((a.id = assessment_results.assessment_id) AND (( SELECT is_admin() AS is_admin) OR (a.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy assessments_delete on public.assessments
  using (( SELECT is_admin() AS is_admin));

alter policy assessments_insert on public.assessments
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy assessments_select on public.assessments
  using (((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) OR (batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[]))));

alter policy assessments_update on public.assessments
  using ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy assignments_delete on public.assignments
  using (( SELECT is_admin() AS is_admin));

alter policy assignments_insert on public.assignments
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy assignments_select on public.assignments
  using (((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) OR ((status = 'published'::text) AND (batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[])))));

alter policy assignments_update on public.assignments
  using ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy attendance_select on public.attendance
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR ( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM class_sessions cs
  WHERE ((cs.id = attendance.session_id) AND (cs.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))));

alter policy corrections_insert on public.attendance_correction_requests
  with check (((status = 'pending'::text) AND (requested_by = ( SELECT auth.uid() AS uid)) AND (reviewed_by IS NULL) AND (((student_id = ( SELECT my_student_id() AS my_student_id)) AND (EXISTS ( SELECT 1
   FROM class_sessions cs
  WHERE ((cs.id = attendance_correction_requests.session_id) AND student_in_batch(attendance_correction_requests.student_id, cs.batch_id))))) OR (EXISTS ( SELECT 1
   FROM class_sessions cs
  WHERE ((cs.id = attendance_correction_requests.session_id) AND (( SELECT is_admin() AS is_admin) OR (cs.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) AND student_in_batch(attendance_correction_requests.student_id, cs.batch_id)))))));

alter policy corrections_select on public.attendance_correction_requests
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM class_sessions cs
  WHERE ((cs.id = attendance_correction_requests.session_id) AND (cs.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))));

alter policy attendance_history_select on public.attendance_history
  using ((EXISTS ( SELECT 1
   FROM (attendance a
     JOIN class_sessions cs ON ((cs.id = a.session_id)))
  WHERE ((a.id = attendance_history.attendance_id) AND ((a.student_id = ( SELECT my_student_id() AS my_student_id)) OR (( SELECT is_admin() AS is_admin) OR (cs.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy audit_select on public.audit_logs
  using (( SELECT is_admin() AS is_admin));

alter policy batch_trainers_write on public.batch_trainers
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy batches_write on public.batches
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy certificates_select on public.certificates
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id)) OR (student_id = ANY (( SELECT my_taught_student_ids() AS my_taught_student_ids)::uuid[]))));

alter policy check_in_attempts_select on public.check_in_attempts
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id))));

alter policy sessions_delete on public.class_sessions
  using (( SELECT is_admin() AS is_admin));

alter policy sessions_insert on public.class_sessions
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy sessions_select on public.class_sessions
  using (((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) OR (batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[]))));

alter policy sessions_update on public.class_sessions
  using ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy courses_write on public.courses
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy enrollments_admin_write on public.enrollments
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy enrollments_select on public.enrollments
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id)) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy fee_waiver_history_select on public.fee_waiver_history
  using ((( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM fees f
  WHERE ((f.id = fee_waiver_history.fee_id) AND (f.student_id = ( SELECT my_student_id() AS my_student_id)))))));

alter policy fees_admin_write on public.fees
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy fees_select on public.fees
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id))));

alter policy internship_reports_insert on public.internship_reports
  with check ((EXISTS ( SELECT 1
   FROM internships i
  WHERE ((i.id = internship_reports.internship_id) AND (i.student_id = ( SELECT my_student_id() AS my_student_id))))));

alter policy internships_admin_insert on public.internships
  with check (( SELECT is_admin() AS is_admin));

alter policy internships_select on public.internships
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id)) OR (mentor_id = ( SELECT my_trainer_id() AS my_trainer_id))));

alter policy internships_update on public.internships
  using ((( SELECT is_admin() AS is_admin) OR (mentor_id = ( SELECT my_trainer_id() AS my_trainer_id))))
  with check ((( SELECT is_admin() AS is_admin) OR (mentor_id = ( SELECT my_trainer_id() AS my_trainer_id))));

alter policy lead_activities_admin_insert on public.lead_activities
  with check ((( SELECT is_admin() AS is_admin) AND (kind <> 'status'::text) AND (created_by = ( SELECT auth.uid() AS uid))));

alter policy lead_activities_admin_read on public.lead_activities
  using (( SELECT is_admin() AS is_admin));

alter policy leads_admin_all on public.leads
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy leave_insert on public.leave_requests
  with check (((student_id = ( SELECT my_student_id() AS my_student_id)) AND (status = 'pending'::text) AND (reviewed_by IS NULL)));

alter policy leave_review on public.leave_requests
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ANY (( SELECT my_taught_student_ids() AS my_taught_student_ids)::uuid[]))))
  with check ((( SELECT is_admin() AS is_admin) OR (student_id = ANY (( SELECT my_taught_student_ids() AS my_taught_student_ids)::uuid[]))));

alter policy leave_select on public.leave_requests
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id)) OR (student_id = ANY (( SELECT my_taught_student_ids() AS my_taught_student_ids)::uuid[]))));

alter policy module_resources_write on public.module_resources
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy modules_write on public.modules
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy notifications_delete on public.notifications
  using ((recipient_id = ( SELECT auth.uid() AS uid)));

alter policy notifications_select on public.notifications
  using ((recipient_id = ( SELECT auth.uid() AS uid)));

alter policy payments_admin_insert on public.payment_records
  with check ((( SELECT is_admin() AS is_admin) AND (recorded_by = ( SELECT auth.uid() AS uid)) AND (NOT is_void)));

alter policy payments_admin_void on public.payment_records
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy payments_select on public.payment_records
  using ((( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM fees f
  WHERE ((f.id = payment_records.fee_id) AND (f.student_id = ( SELECT my_student_id() AS my_student_id)))))));

alter policy interviews_admin_write on public.placement_interviews
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy interviews_select on public.placement_interviews
  using ((( SELECT is_admin() AS is_admin) OR (placement_student(placement_id) = ( SELECT my_student_id() AS my_student_id))));

alter policy placements_admin_write on public.placements
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy placements_select on public.placements
  using (( SELECT is_admin() AS is_admin));

alter policy profiles_select on public.profiles
  using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));

alter policy profiles_update on public.profiles
  using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)))
  with check (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));

alter policy project_submission_history_select on public.project_submission_history
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM (project_submissions ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_submission_history.submission_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy project_submissions_select on public.project_submissions
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_submissions.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy project_team_members_select on public.project_team_members
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_team_members.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy project_team_members_write on public.project_team_members
  using ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_team_members.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))))
  with check ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_team_members.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))));

alter policy project_teams_select on public.project_teams
  using ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_teams.project_id) AND ((( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) OR (p.batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[])))))));

alter policy project_teams_write on public.project_teams
  using ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_teams.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))))
  with check ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_teams.project_id) AND (( SELECT is_admin() AS is_admin) OR (p.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[])))))));

alter policy projects_delete on public.projects
  using (( SELECT is_admin() AS is_admin));

alter policy projects_insert on public.projects
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy projects_select on public.projects
  using (((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))) OR (batch_id = ANY (( SELECT my_enrolled_batch_ids() AS my_enrolled_batch_ids)::uuid[]))));

alter policy projects_update on public.projects
  using ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))
  with check ((( SELECT is_admin() AS is_admin) OR (batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))));

alter policy documents_admin_delete on public.student_documents
  using (( SELECT is_admin() AS is_admin));

alter policy documents_admin_update on public.student_documents
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy documents_insert on public.student_documents
  with check (((uploaded_by = ( SELECT auth.uid() AS uid)) AND (verified = false) AND (( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id))) AND (file_path ~~ ((student_id)::text || '/%'::text))));

alter policy documents_select on public.student_documents
  using ((( SELECT is_admin() AS is_admin) OR (student_id = ( SELECT my_student_id() AS my_student_id))));

alter policy students_admin_insert on public.students
  with check (( SELECT is_admin() AS is_admin));

alter policy students_select on public.students
  using ((( SELECT is_admin() AS is_admin) OR (profile_id = ( SELECT auth.uid() AS uid)) OR (id = ANY (( SELECT my_taught_student_ids() AS my_taught_student_ids)::uuid[]))));

alter policy students_update on public.students
  using ((( SELECT is_admin() AS is_admin) OR (profile_id = ( SELECT auth.uid() AS uid))))
  with check ((( SELECT is_admin() AS is_admin) OR (profile_id = ( SELECT auth.uid() AS uid))));

alter policy submission_history_select on public.submission_history
  using ((EXISTS ( SELECT 1
   FROM (submissions s
     JOIN assignments a ON ((a.id = s.assignment_id)))
  WHERE ((s.id = submission_history.submission_id) AND ((s.student_id = ( SELECT my_student_id() AS my_student_id)) OR (( SELECT is_admin() AS is_admin) OR (a.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy submissions_select on public.submissions
  using (((student_id = ( SELECT my_student_id() AS my_student_id)) OR (EXISTS ( SELECT 1
   FROM assignments a
  WHERE ((a.id = submissions.assignment_id) AND (( SELECT is_admin() AS is_admin) OR (a.batch_id = ANY (( SELECT my_batch_ids() AS my_batch_ids)::uuid[]))))))));

alter policy trainers_admin_insert on public.trainers
  with check (( SELECT is_admin() AS is_admin));

alter policy trainers_admin_update on public.trainers
  using (( SELECT is_admin() AS is_admin))
  with check (( SELECT is_admin() AS is_admin));

alter policy trainers_select on public.trainers
  using ((( SELECT is_admin() AS is_admin) OR (profile_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM (batch_trainers bt
     JOIN enrollments e ON ((e.batch_id = bt.batch_id)))
  WHERE ((bt.trainer_id = trainers.id) AND (e.student_id = ( SELECT my_student_id() AS my_student_id)))))));

