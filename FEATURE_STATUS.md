# Feature status

Updated 7 Dec 2026 against the master prompt (ERP + LMS + AI). "Tested" names the test that ran in this round on the local Supabase stack. Earlier rounds' live tests are in the project files (`full-e2e-test/`, `attendance-punch/`, `join-login-flow/`, `voice-ai/`, …).

Legend: **Completed** (built and tested) · **Partial** (works, a named part is missing) · **Pending** (not built) · **Blocked** · **Needs real data** · **Needs user approval**

## Summary

| Group | Items |
| --- | --- |
| Completed | roles + RLS, admissions, courses/modules/batches, **lessons + progress (new)**, attendance, assignments, projects, assessments, analytics, manual fees, **installments (new)**, certificates incl. **decline (new)**, internships, placements, Briwon AI (rule-based), notifications incl. **new-lesson (new)**, announcements, settings, audit log, storage, points, referrals, device lock |
| Partial | email notifications (only access/invite emails use Gmail SMTP; reminders are in-app only) |
| Pending | Content-Security-Policy header; production backup status unverified; badges off until reviewed (see “Advanced modules” below) |
| Needs real data | lesson content for the 4 courses, course fees per student, academy facts the AI leaves blank (laptop, language, refund policy), company/placement records |
| Needs user approval | run the SAFE SQL in production, merge the PR, Gmail SMTP credentials (optional), MFA for admins, merge AI knowledge PR #51 |
| Blocked | none |

## Advanced modules (B–N), round of 8 Dec 2026

Full plan, schema changes and status per module: [ERP_MODULES.md](./ERP_MODULES.md).

| Module | Status | Notes |
| --- | --- | --- |
| B. Timetable & scheduling | **Completed** | holidays, mentor availability, conflict guard (mentor + room + holiday), reschedule / cancel reasons + history, calendar for all roles, in-app reminders ~1 h before class (pg_cron). Sessions were already linked to attendance. |
| D. Support helpdesk | **Completed** | tickets TKT-YYYY-NNNN, 6 categories, priority, assignment, statuses, replies + attachments (private bucket), staff-only notes, resolution note, history; students see only their own, mentors only assigned or Academic/Attendance tickets of their students |
| K. Notice board & events | **Completed** | notice categories, scheduled publishing (pg_cron), read/unread + "seen by" counts; events (workshop/seminar/event/holiday) draft → published → cancelled, optional registration with seats and deadline |
| C. Online exams | **Completed** | question bank (MCQ single/multi + written, draft/approved/retired), course or module tests per batch, server-side timer and open window, attempt limit, auto-save, auto-submit on timeout (pg_cron + on reopen), auto MCQ marking, mentor marks written answers with feedback, results auto or after release. No proctoring is claimed. |
| M. Security monitoring | **Completed** | sign-in success/failure/blocked/logout/password-change events (email hashed with a server salt, IP hashed, never passwords or tokens), suspicious-activity alert to admins (5 failures per account or 10 per network in 15 min, max once an hour), scrubbed app-error log, pg_cron job health, admin can view and end a user's sessions, users see their own sign-in activity and can sign out on all devices. Logs kept 180 days (errors 90). |
| J. Workflow automation | **Completed** | 8 in-app workflows (admission follow-up, assignment deadline, class reminder, pending reviews, fee due, certificate eligibility, internship weekly report, support follow-up); admin on/off, interval and settings; pg_cron every 15 min; duplicate prevention per reminder; run log; retry with back-off, admins alerted after repeated failures. Only "Class reminder" starts on. Email/SMS/WhatsApp stay off until a provider is configured and approved. |
| L. Backup & recovery | **Documented, production unverified** | [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md): plan capabilities from the Supabase docs (Free has no automatic backups; Pro 7 days; PITR paid add-on; Storage files never in DB backups), verification checklist, read-only `scripts/backup/db-dump.sh` + `storage-backup.mjs` (tested locally), restore runbook (new project first, never in place without approval). Production backup status must be checked in the dashboard. |
| E. Digital library | **Completed** | files (private bucket `library-files`, 10 MB) or links; 8 categories, tags, search; course / module / batch mapping; mentor uploads need admin approval; version history; every open logged and counted; students see only published items for their own course/batch. Starts empty: no content was invented. |
| F. Student portfolio | **Completed** | student-written page at `/p/<name>`; private by default; public only after the student ticks consent AND an admin approves; any change goes back to review; student can withdraw at once; admin can hide with a reason; e-mail/phone refused; public page shows only chosen skills, approved certificates (with verify link) and projects (approved Briwon projects marked). |
| G. Staff (mentor) management | **Completed** | HR details in a separate admin-only table (employment, joining date, experience, max weekly hours, admin notes; mentor edits only bio/skills/qualifications), leave requests with admin approval (approved leave blocks new classes for that mentor; existing classes listed to reassign), workload per mentor (batches, classes/hours this week vs limit, reviews waiting, open tickets, leave). Students have no access. |
| H. Inventory & assets | **Completed** | asset register with server tags AST-YYYY-NNNN, category, serial (unique), location, condition, status; assign to a person/batch/room and receive back with condition; repairs (status follows records); history and audit log. Purchase price, date, warranty and supplier are optional and shown as "Not recorded" until entered from the bill. Holders see their own equipment on Account (no prices). |
| I. Advanced reports & exports | **Completed** | 14 reports (9 existing + exam results, support tickets, library usage, assets, mentor leave) in CSV, Excel (.xlsx) and PDF. A registry decides per report who may export and which columns each role gets: mentors get only their batches (RLS) and never contact details or fees; students get only their own attendance, assignments and points. Every export is audit-logged with format and row count. |
| N. Gamification | **Completed** | builds on the existing points ledger (verified activities, audited corrections, unchanged). Adds badges awarded hourly only from verified records (no manual award, students cannot claim; admin revoke/restore with reason, audit-logged; all badges start switched off) and an opt-in batch leaderboard (first name + initial, last 30 days). |

Tests for I, N: unit 7 (`src/lib/reports.test.ts`, `src/lib/xlsx.test.ts`), database 4 (`tests/integration/gamification.test.ts`), browser/HTTP 19/19 (`reports-gamification/e2e-reports-gamification.cjs`: role checks, Excel opened with openpyxl, PDF signature). Full suite 362/362 on a fresh database with the N SAFE file applied twice.

Tests for G, H: unit 2, database 7 (`tests/integration/staff-assets.test.ts`), browser 12/12 (`staff-assets/e2e-staff-assets.cjs`). Full suite 351/351 on a fresh database with the G+H SAFE file applied twice.

Tests for E, F: unit 3, database 11 (`tests/integration/library-portfolio.test.ts`), browser 17/17 (`library-portfolio/e2e-library-portfolio.cjs`). Full suite 342/342 on a fresh database with the E+F SAFE file applied twice.

Tests for M, J: unit 2 (`src/lib/scrub.test.ts`), database 8 (`tests/integration/security-workflows.test.ts`), browser 14/14 (`security-workflows/e2e-security-workflows.cjs`). Full suite 328/328 on a fresh database with the M+J SAFE file applied (twice, to prove it is re-runnable).

Tests for C: unit 4, database 9 (`tests/integration/exams.test.ts`), browser 12/12 (`online-exams/e2e-exams.cjs`). Full DB suite 80/80 after applying the exams SAFE file over existing data.

Tests for B, D, K: unit 10 (`src/lib/erp-validation.test.ts`), database 14 (`tests/integration/erp-modules-b-d-k.test.ts`), browser 15/15 (`erp-modules-b-d-k/e2e-b-d-k.cjs` in the project files). Full DB suite 71/71 on a database where the production SAFE file was applied over existing data.

## Details: what exists and how it works

### Roles and access (Completed)
`profiles.role` = admin / trainer (shown as Mentor) / student. Pages check the role on the server (`requireRole`, `requireStudentPage`, `requireTrainerPage`); every table has RLS so the database enforces the same rules (students: `my_student_id()`; trainers: `batch_trainers` via `my_taught_student_ids()`; admin: `is_admin()`). Role changes only by an admin (trigger), never your own, never the last admin. Tested: `tests/integration/database.test.ts` (isolation, IDOR, escalation).

### Admission and enrollment (Completed)
Admission form → `admit_student()` creates the student, enrollment and fee in one transaction; Student ID `BRI-YYYY-NNNN` from `id_counters`; duplicate email blocked by a unique constraint and a friendly message. Login is created at once (username + temporary password the student must change) or by invitation email; passwords are never stored by the portal. Public join link → admin approval.

### Courses, batches and LMS
- **Courses / modules / resources / batches / enrollment / transfer / withdraw** (Completed). Course codes ADM-3M, PDM-4M, MCM-5M, DCM-6M were supplied earlier as a SAFE, no-duplicate insert.
- **Lessons** (Completed, new). Admin → Courses & Modules → course → **Add lesson** under a module: title, position, summary, notes, video link, material link, minutes, status. New lessons default to **Draft** so unapproved content is never shown as official curriculum; the eye icon publishes or hides. Table `lessons`, RLS: students see published lessons of their own course only; trainers of the course see drafts too; only admins write.
- **Learning progress and "continue learning"** (Completed, new). Student → My course shows a progress bar (`X of Y lessons`), a **Start / Continue: <next lesson>** button, per-module tick counts and a tick per lesson. Lesson page: embedded YouTube / Vimeo / Google Drive player (only validated https ids), notes, material link, **Mark as completed** (server time), Previous / Next. Table `lesson_progress`. Trainers and admins see each student's lesson progress on the student profile. Tested: `src/lib/lms.test.ts` (6), `tests/integration/lms-fees.test.ts` (7 lesson tests), browser script `lms-fees-e2e.cjs`.
- **Needs real data**: the lessons themselves. Nothing was invented; the academy adds approved content.

### Attendance (Completed)
Punch In popup after login when a scheduled session is open; student presses **Punch In**; `student_check_in_verified` checks enrollment, session, duplicate and WiFi/GPS rules and stores the **server** time; 0–14 min Present, 15–30 Late, >30 Absent (configurable). Login alone never marks attendance. Admin/trainer register, corrections with reason, history, audit log, CSV export, percentages. WiFi check uses the request IP from Vercel's headers (admin lists academy IPs); GPS is read once, never tracked.

### Assignments, projects, assessments (Completed)
Create (draft/publish, deadline, marks, late policy, attachment) → student submits text/file/link → review with marks, feedback, approve / revision / reject, full history. 4 mini-projects + capstone + presentation, team projects, named mentor. Assessments by type incl. Final.

### Performance analytics (Completed)
Admin, mentor and student dashboards and reports read live rows (attendance %, late count, submissions on time, marks, projects, final assessment, points); every chart has an empty state; no sample numbers.

### Manual fees, no payment gateway (Completed)
Fee per enrollment (entered by admin), payments recorded by hand (Cash / UPI / Bank transfer / Card on POS machine / Cheque / Other are **labels only**), append-only with void + reason, cannot exceed balance, waivers with reason and history, PDF receipts, overdue list, audit log.
- **Installments** (Completed, new). Admin → Fees → student → **Installment plan → Add installment** (number, label, amount, due date). The database refuses a plan larger than total − waiver. Status per installment (Paid, Part paid, Due soon, Overdue, Upcoming) is computed by applying the manually recorded paid amount to the oldest due dates first (`src/lib/domain/installments.ts`); nothing is ever marked paid automatically. Students see their plan on My fees. Table `fee_installments` (admin write, student read own, audit-logged). Tested: 6 unit tests, 3 DB tests, browser script.

### Certificates (Completed)
8-rule eligibility from real records (attendance ≥ 75%, ≥ 80% on time, each required assignment ≥ 50%, 4 mini-projects, capstone submitted + presented with ≥ 50/100, final ≥ 60%, fees cleared or waived), grades Distinction/Merit/Pass/Not Yet Complete, admin approval, number, PDF with QR, public verification page (name, course, grade, dates, status only), revoke with reason.
- **Decline with reason** (Completed, new). Admin → Certificates → **Decline** → reason → the student sees it on their Certificate page and gets a notification; history kept in `certificate_decisions`; approving later still works; an issued certificate can't be declined (revoke instead). Tested: 2 DB tests.

### Internship and placement (Completed)
Internships with mentor, weekly tasks and reports, feedback, final evaluation, status; resume and portfolio; mock interviews; placements with company, role, rounds, application and offer status. **Needs real data**: companies and placements only from staff; no partnerships, rates or guarantees are shown.

### Briwon AI (Completed, rule-based)
Free, no paid API. Matcher over verified academy knowledge (`src/lib/ai/academy-kb.ts`), admin-editable knowledge base (`assistant_kb_entries`), live role-scoped answers (own attendance, fees, assignments for students; batch data for mentors; counts for admin), portal navigation and voice. Unknown → says it is not available and points to the admin or mentor. Knowledge expansion (academy overview, digital-marketing notes, 18-part KB) is in **PR #51** from another thread and was not duplicated here. **Needs real data**: laptop, language and refund answers are left for the admin to fill.

### Notifications and announcements
In-app notification center with read/unread (`notifications.read_at`), announcements per batch or academy, daily alerts by `pg_cron` (attendance warnings, deadlines, low performance, low points), certificate, feedback and internship notifications (Completed). **New lesson** notification to actively enrolled students on publish (Completed, new). Email: only account-access emails use Gmail SMTP when `SMTP_USER/SMTP_PASS` are set (**Partial / Needs user approval**); the portal never claims an email was delivered unless the send succeeded.

### Settings, audit logs, security (Completed)
Academy settings with change history (attendance windows, late weight, grades, eligibility thresholds), WiFi networks, assistant knowledge, points rules, one-device switch. Audit log by trigger on all sensitive tables (now also `fee_installments`) plus logged actions (role changes, invites, certificate decline); no passwords or secrets. Security review: [SECURITY_AUDIT.md](./SECURITY_AUDIT.md). **Pending**: CSP header.

### Storage (Completed)
Private buckets `student-files`, `course-files`, `admin-files`; owner-folder policies; type and 10 MB size checks; signed URLs only after an access check.

## Tests run in this round
| Check | Result |
| --- | --- |
| TypeScript, ESLint | pass, 0 errors |
| Unit tests | **224 / 224** (212 existing + 12 new) |
| DB integration, new file `lms-fees.test.ts` | **12 / 12** |
| DB integration, existing `database.test.ts` + `devices.test.ts` | **45 / 45** on a fresh database before the changes; on the re-used database after the changes 53 / 55, the 2 failures are known re-run effects (certificate already issued, payment already recorded by the first run), not caused by this change |
| Browser end-to-end (`lms-fees-e2e.cjs`, admin + mentor + student on mobile size) | **14 / 14** |
| `next build` (production) | pass |
