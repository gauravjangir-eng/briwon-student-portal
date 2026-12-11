// One-time "already applied?" checks for the migrations written before automatic
// migrations existed. Until then every SQL file was run by hand in the Supabase SQL
// editor (sometimes as a *-SAFE.sql copy, sometimes out of order), so the production
// migration history table does not know about them.
//
// Each entry is a SQL expression that returns true when the objects that migration
// creates are already in the database. When it is true, the runner only records the
// migration as applied and does not run it again. When it is false, the runner runs it.
//
// Migrations added after this list need no probe: they are applied automatically on
// merge, so the history table always knows about them. Do not run new migrations by
// hand in the SQL editor any more.

const table = (name) => `(to_regclass('public.${name}') is not null)`;
const fn = (name) =>
  `exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '${name}')`;
const fnBody = (name, marker) =>
  `exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '${name}' and p.prosrc ilike '%${marker.replace(/'/g, "''")}%')`;
const fnArg = (name, arg) =>
  `exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '${name}' and '${arg}' = any(p.proargnames))`;
const col = (tbl, column) =>
  `exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = '${tbl}' and column_name = '${column}')`;
const policy = (schema, tbl, name) =>
  `exists (select 1 from pg_policies where schemaname = '${schema}' and tablename = '${tbl}' and policyname = '${name.replace(/'/g, "''")}')`;
// cron.job only exists once pg_cron is enabled, so it is read through query_to_xml (run only
// when the table is there) to keep this probe valid on a database without pg_cron.
const cronJob = (name) =>
  `(case when to_regclass('cron.job') is null then false else (xpath('/row/c/text()', query_to_xml('select count(*) as c from cron.job where jobname = ''${name}''', false, true, '')))[1]::text::int > 0 end)`;
const all = (...parts) => `(${parts.join(" and ")})`;

export const BASELINE_CUTOFF = "20261213000100";

export const probes = {
  "20261127000100": all(table("profiles"), table("audit_logs")),
  "20261127000200": all(fn("is_admin"), fn("my_student_id")),
  "20261127000300": policy("public", "announcements", "announcements_select"),
  "20261127000400": fn("try_uuid"),
  "20261127000500": all(table("leads"), table("lead_activities")),
  "20261127000600": fnBody("students_guard", "old.profile_id is null"),
  "20261127000700": fn("fees_within_total"),
  "20261127000800": table("module_resources"),
  "20261127000900": all(table("project_teams"), table("project_team_members")),
  "20261127001000": policy("storage", "objects", "student files read own project submission"),
  "20261127001100": all(table("project_submission_history"), table("assessment_result_history")),
  "20261127001200": table("fee_waiver_history"),
  "20261127001300": fnBody("submit_project", "v_prev_file"),
  "20261127001400": fn("my_enrolled_batch_ids"),
  "20261127001500": table("certificate_events"),
  "20261127001600": table("certificate_verification_attempts"),
  "20261127001700": all(table("points_rules"), table("points_transactions")),
  "20261127001800": fn("points_history"),
  "20261127001900": all(table("internship_updates"), table("mock_interviews")),
  "20261128000100": fn("points_on_source_delete"),
  "20261128000200": fnArg("admit_student", "p_student_id"),
  "20261128000300": fn("points_notify"),
  "20261128000400": cronJob("briwon-daily-alerts"),
  "20261130000100": fn("admin_account_status"),
  "20261201000100": `(case when to_regclass('public.profiles') is null then false else has_table_privilege('authenticated', 'public.profiles', 'select') end)`,
  "20261202000100": all(table("referral_codes"), table("referrals")),
  "20261202000200": table("academy_networks"),
  "20261202000500": all(table("account_devices"), table("device_requests"), col("profiles", "username")),
  "20261202000900": fn("points_send_reminders"),
  "20261203000100": table("assistant_kb_entries"),
  "20261205000100": table("access_requests"),
  "20261205000200": fnBody("enrollments_validate", "archived_at is null"),
  "20261205000300": `(to_regclass('public.announcements_batch_idx') is not null)`,
  "20261205000400": fn("remove_admin"),
  "20261207000100": all(table("lessons"), table("lesson_progress")),
  "20261207000200": table("fee_installments"),
  "20261207000300": table("certificate_decisions"),
  "20261208000100": all(table("holidays"), table("trainer_availability"), table("session_changes")),
  "20261208000200": all(table("support_tickets"), table("support_ticket_messages")),
  "20261208000300": all(table("announcement_reads"), table("academy_events")),
  "20261209000100": all(table("exams"), table("exam_attempts")),
  "20261210000100": all(table("security_events"), table("app_error_logs")),
  "20261210000200": all(table("workflow_rules"), table("workflow_runs")),
  "20261211000100": all(table("library_items"), table("library_downloads")),
  "20261211000200": all(table("portfolios"), table("portfolio_items")),
  "20261212000100": all(table("staff_profiles"), table("staff_leave")),
  "20261212000200": all(table("assets"), table("asset_assignments")),
  "20261213000100": all(table("badges"), table("student_badges")),
};
