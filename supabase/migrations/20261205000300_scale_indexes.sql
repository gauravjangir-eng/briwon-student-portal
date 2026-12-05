-- =====================================================================
-- Ready for ~400 daily users: indexes for the lookups every student page makes.
--
-- SAFE / additive only: every statement is "create index if not exists" or
-- "analyze". No table, column, row, policy or function is changed or removed,
-- so running it twice, or on a database that already has some of these, is fine.
-- The tables are small (thousands of rows), so each index builds in well under
-- a second.
--
-- Why: Row Level Security filters most student reads by student_id
-- ("only my rows"). Without an index on that column Postgres reads the whole
-- table for every student on every page. That is invisible with 20 students and
-- grows with every student and every day of attendance.
-- =====================================================================

-- Student pages: "my" rows ------------------------------------------------
-- Dashboard "recent attendance" (latest 5 of my marks) without sorting all of them.
create index if not exists attendance_student_created_idx on public.attendance (student_id, created_at desc);
-- Bell icon: unread count for the signed-in person (every page load).
create index if not exists notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
create index if not exists internships_student_idx on public.internships (student_id);
create index if not exists placements_student_idx on public.placements (student_id);
create index if not exists leave_requests_student_idx on public.leave_requests (student_id);
create index if not exists attendance_corrections_student_idx on public.attendance_correction_requests (student_id);
create index if not exists project_submissions_student_idx on public.project_submissions (student_id);
create index if not exists assessment_results_student_idx on public.assessment_results (student_id);
create index if not exists certificates_student_idx on public.certificates (student_id);
create index if not exists student_documents_student_idx on public.student_documents (student_id);
create index if not exists points_requests_student_idx on public.points_requests (student_id);

-- Children looked up by their parent -------------------------------------
create index if not exists internship_tasks_internship_idx on public.internship_tasks (internship_id);
create index if not exists placement_interviews_placement_idx on public.placement_interviews (placement_id);
create index if not exists assessments_batch_idx on public.assessments (batch_id);
create index if not exists announcements_batch_idx on public.announcements (batch_id) where batch_id is not null;
create index if not exists assignments_module_idx on public.assignments (module_id) where module_id is not null;
create index if not exists class_sessions_module_idx on public.class_sessions (module_id) where module_id is not null;

-- Mentor and admin views --------------------------------------------------
-- Mentor timetable ("my sessions").
create index if not exists class_sessions_trainer_time_idx on public.class_sessions (trainer_id, starts_at);
-- Admin attendance page: blocked check-ins per class.
create index if not exists check_in_attempts_session_idx on public.check_in_attempts (session_id, attempted_at desc);
-- Admin "leave requests waiting" list.
create index if not exists leave_requests_status_idx on public.leave_requests (status, created_at desc);

-- Fresh statistics so the planner starts using the new indexes at once.
analyze public.attendance;
analyze public.notifications;
analyze public.class_sessions;
analyze public.check_in_attempts;
analyze public.enrollments;
analyze public.students;
