#!/usr/bin/env node
// Test data report and cleanup for the LOCAL development database only.
//
//   node scripts/test-data/test-data.mjs            report: what counts as test data (changes nothing)
//   node scripts/test-data/test-data.mjs --rehearse runs the cleanup inside a transaction, then rolls it back
//   node scripts/test-data/test-data.mjs --apply --yes-delete-test-data
//                                                   deletes the test data for real
//
// It talks to the local Supabase Postgres container directly, so it can never reach a
// hosted (production) database. Demo seed data and anything not clearly labelled is kept.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_briwon-student-portal";
const args = new Set(process.argv.slice(2));
const mode = args.has("--apply") ? "apply" : args.has("--rehearse") ? "rehearse" : "report";
if (mode === "apply" && !args.has("--yes-delete-test-data")) {
  console.error("Refusing to delete: add --yes-delete-test-data to confirm. Run --rehearse first.");
  process.exit(1);
}

const sets = fs.readFileSync(path.join(here, "test-data.sql"), "utf8");
const count = (label, table, set) => `select '${label}' as what, count(*) as rows from ${table} where id in (select id from ${set})`;
const report = [
  count("students (TEST / test-created)", "public.students", "t_students"),
  count("login accounts (test-only)", "auth.users", "t_users"),
  count("courses", "public.courses", "t_courses"),
  count("batches", "public.batches", "t_batches"),
  count("enrollments", "public.enrollments", "t_enrollments"),
  count("fees", "public.fees", "t_fees"),
  `select 'payments' as what, count(*) as rows from public.payment_records where fee_id in (select id from t_fees)`,
  count("assignments", "public.assignments", "t_assignments"),
  count("class sessions", "public.class_sessions", "t_sessions"),
  count("assessments", "public.assessments", "t_assessments"),
  count("projects", "public.projects", "t_projects"),
  count("enquiries (leads)", "public.leads", "t_leads"),
  `select 'certificates' as what, count(*) as rows from public.certificates where student_id in (select id from t_students)`,
  `select 'internships' as what, count(*) as rows from public.internships where student_id in (select id from t_students)`,
  `select 'placements' as what, count(*) as rows from public.placements where student_id in (select id from t_students)`,
  `select 'mock interviews' as what, count(*) as rows from public.mock_interviews where student_id in (select id from t_students)`,
  `select 'documents' as what, count(*) as rows from public.student_documents where student_id in (select id from t_students)`,
  count("points transactions", "public.points_transactions", "t_points"),
  `select 'of which on demo students' as what, count(*) as rows from public.points_transactions where id in (select id from t_points) and student_id not in (select id from t_students)`,
  count("notifications", "public.notifications", "t_notifications"),
].join("\nunion all\n") + ";";

const S = (col, set) => `${col} in (select id from ${set})`;
const cleanup = `
-- Guard / bookkeeping triggers that would block or add noise to a dev cleanup (re-enabled below, same transaction)
alter table public.payment_records disable trigger payments_guard;
alter table public.points_transactions disable trigger points_transactions_guard;
alter table public.submissions disable trigger points_on_submission_delete;
alter table public.assessment_results disable trigger points_on_result_delete;
alter table public.project_submissions disable trigger points_on_project_submission_delete;
alter table public.assignments disable trigger points_on_assignment_delete;
alter table public.class_sessions disable trigger points_on_session_delete;
alter table public.attendance disable trigger points_on_attendance_change;

delete from public.points_requests where ${S("student_id", "t_students")} or ${S("transaction_id", "t_points")};
delete from public.points_transactions where ${S("id", "t_points")};
delete from public.leads where ${S("id", "t_leads")};
delete from public.fee_waiver_history where ${S("fee_id", "t_fees")};
delete from public.payment_records where ${S("fee_id", "t_fees")};
delete from public.fees where ${S("id", "t_fees")};
delete from public.certificates where ${S("student_id", "t_students")} or ${S("enrollment_id", "t_enrollments")};
delete from public.internships where ${S("student_id", "t_students")};
delete from public.placements where ${S("student_id", "t_students")};
delete from public.mock_interviews where ${S("student_id", "t_students")};
delete from public.student_documents where ${S("student_id", "t_students")};
delete from public.leave_requests where ${S("student_id", "t_students")};
delete from public.attendance_correction_requests where ${S("student_id", "t_students")};
delete from public.check_in_attempts where ${S("student_id", "t_students")};
delete from public.attendance where ${S("student_id", "t_students")};
delete from public.assessment_results where ${S("student_id", "t_students")};
delete from public.project_team_members where ${S("student_id", "t_students")};
delete from public.project_submissions where ${S("student_id", "t_students")};
delete from public.submissions where ${S("student_id", "t_students")};
delete from public.assignments where ${S("id", "t_assignments")};
delete from public.class_sessions where ${S("id", "t_sessions")};
delete from public.assessments where ${S("id", "t_assessments")};
delete from public.projects where ${S("id", "t_projects")};
update public.enrollments set transferred_from = null where ${S("transferred_from", "t_enrollments")};
delete from public.enrollments where ${S("id", "t_enrollments")};
delete from public.students where ${S("id", "t_students")};
delete from public.batches where ${S("id", "t_batches")};
delete from public.courses where ${S("id", "t_courses")};
delete from public.notifications where ${S("id", "t_notifications")};
delete from auth.users where ${S("id", "t_users")};

alter table public.payment_records enable trigger payments_guard;
alter table public.points_transactions enable trigger points_transactions_guard;
alter table public.submissions enable trigger points_on_submission_delete;
alter table public.assessment_results enable trigger points_on_result_delete;
alter table public.project_submissions enable trigger points_on_project_submission_delete;
alter table public.assignments enable trigger points_on_assignment_delete;
alter table public.class_sessions enable trigger points_on_session_delete;
alter table public.attendance enable trigger points_on_attendance_change;
`;

const sql = [
  "\\set ON_ERROR_STOP on",
  "begin;",
  sets,
  mode === "report" ? report : "",
  mode !== "report" ? cleanup : "",
  mode !== "report" ? `select 'test students left' as what, count(*) as rows from public.students where full_name ilike 'TEST %' or full_name = 'Test Admission';` : "",
  mode === "apply" ? "commit;" : "rollback;",
].join("\n");

console.log(mode === "report" ? "Test data in the local database (nothing is changed):\n"
  : mode === "rehearse" ? "Rehearsal: deleting inside a transaction, then rolling back (nothing is changed):\n"
  : "Deleting test data from the local database:\n");
try {
  const out = execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-P", "pager=off"], { input: sql, encoding: "utf8" });
  console.log(out.split("\n").filter((l) => !/^(BEGIN|ROLLBACK|COMMIT|SELECT \d+|INSERT \d+ \d+|ALTER TABLE)$/.test(l.trim())).join("\n"));
  console.log(mode === "apply" ? "Done. Test data removed." : "Nothing was changed.");
} catch (e) {
  console.error((e.stdout ?? "") + (e.stderr ?? e.message));
  console.error("Stopped. The transaction was rolled back, nothing was changed.");
  process.exit(1);
}
