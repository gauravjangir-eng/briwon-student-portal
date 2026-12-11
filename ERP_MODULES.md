# Advanced ERP modules (B–N)

Requested 7 Dec 2026. Built in priority order, one reviewed PR per group, on top of PR #52. Every database change is an additive migration that is also shipped as a single `step1-SAFE` SQL file for production (run by the academy in the Supabase SQL editor) plus a `step2-check-READONLY` file.

Priority order: **B, D, K** (daily operations) → **C** exams → **M, J, L** (security, automation, backups) → **E, F** (library, portfolio) → **G, H, I, N** (staff, inventory, reports, gamification).

## Audit: what already existed and is reused

| Area | Existing | Reused for |
| --- | --- | --- |
| `class_sessions` (batch, mentor, start/end, location, meeting link, status) + `attendance.session_id` | yes | B: timetable is these sessions; attendance stays linked |
| Cancel / reschedule notifications (`sessions_notify`) | yes | B keeps them and adds reasons + history |
| `announcements` (audience, batch, pin, expiry) + notify trigger | yes | K: notice board, now with categories, scheduling, read tracking |
| `notifications`, `audit_logs`, `audit_trigger()` | yes | all modules |
| `points_*` tables, rules, history, requests | yes | N will extend, not rebuild |
| `trainers` (Mentor), `batch_trainers`, `leave_requests` (students) | yes | G will extend |
| Reports + CSV export (`/api/export/[report]`) | yes (admin) | I will extend |
| Private storage buckets + `/api/files` signed URLs | yes | D adds `support-files` |

## B. Timetable and scheduling — Completed

Schema (`20261208000100_timetable_holidays.sql`):
- `holidays` (date, name, batch or whole academy). Admin writes; everyone reads the holidays that apply to them.
- `trainer_availability` (mentor, weekday, from, to). A mentor edits only their own; admins edit all; students cannot read it.
- `class_sessions` + `cancel_reason`, `reschedule_reason`, `reminder_sent_at`.
- `session_changes`: one row per reschedule, cancel, restore, mentor change or room change (who, when, old/new time, reason). Visible to the batch and its staff.
- Trigger `class_sessions_guard`: refuses a class on a holiday, a mentor double-booking and a room double-booking (same room name, ignoring case and spaces; "online / zoom / meet / teams" are not rooms). Runs only when a class is created or its time, mentor, room or status changes, so existing rows are untouched.
- `generate_batch_sessions` now skips holidays and clashes instead of failing.
- `cancel_sessions_for_holiday(holiday)` (admin, explicit).
- `session_reminders_internal()` every 15 min (pg_cron): one in-app reminder per class about an hour before, to the batch and the mentor.

Pages: **Calendar** (`/calendar`, all roles; month grid on desktop, agenda list on mobile), **Holidays** (`/admin/holidays`), **Mentor availability** (`/academics/availability`), session page shows change history, cancel asks for a reason, restore re-checks clashes, warns when a class is outside the mentor's hours.

## D. Support helpdesk — Completed

Schema (`20261208000200_helpdesk.sql`): `support_tickets`, `support_ticket_messages`, `support_ticket_events`, private bucket `support-files/<ticket_id>/…`.
- Anyone signed in raises a ticket for themselves (category Academic / Technical / Attendance / Fees / Account / Other, priority; "Urgent" is staff-only). Status, assignment and resolution cannot be set at creation.
- Access: requester sees own ticket; admins see all; a mentor sees tickets assigned to them and Academic / Attendance tickets from students they teach. Fees / Account stay with admins unless assigned.
- Staff-only notes are invisible to the requester (also hidden from the requester's history).
- `update_support_ticket()` is the only way to change status / priority / assignment (admin assigns; resolution note required to resolve; requester can only close or reopen). Every change is in the ticket history, audited, and notifies the right person. A requester reply re-opens a "waiting" or "resolved" ticket.
- Names are stored on the ticket and message at creation, so mentors never need read access to `profiles`.

Pages: `/support` (list, filters, counts) and `/support/[id]` (conversation, attachments, handling panel, history).

## K. Notice board and events — Completed

Schema (`20261208000300_notices_events.sql`):
- `announcements.category` (General, Batch notice, Holiday, Workshop, Seminar, Event, Exam, Fees), `announcements.notified_at`.
- Scheduling: a notice with a future publish time is hidden from its audience and sends no notification until then; `publish_scheduled_announcements_internal()` (pg_cron, every 10 min) sends each notice exactly once.
- `announcement_reads`: read/unread per person; admins and authors see "seen by N".
- `academy_events` (workshop / seminar / event / holiday; draft → published → cancelled; batch or whole academy; venue / online link) and `event_registrations` (optional, seats and deadline enforced under a row lock in `register_for_event`). Registrant names are visible only to admins; others see a seat count.

Pages: `/announcements` (Notice board: categories, schedule, New badge), `/events`.

## C. Online examination system — Completed

Schema (`20261209000100_online_exams.sql`): `exam_questions_bank`, `exams`, `exam_paper`, `exam_attempts`, `exam_answers`. Existing **Assessments** (offline marks) are unchanged; online exams are a separate, additive feature.
- Question bank per course: MCQ (2–8 options, one or more correct; all-or-nothing marking) and written questions; draft → approved → retired. Only mentors of the course and admins can read or write it; students never can.
- Exam per batch, course test or module test: duration, open/close window, attempts allowed (1–10), pass %, optional shuffle, results "auto" (shown once marked) or "manual" (mentor releases). Publishing needs at least one question and notifies the batch. Once a student starts, questions, duration and opening time are locked.
- Server-side timing: `start_exam_attempt` fixes `deadline_at = min(start + duration, closes_at)`; `save_exam_answer` refuses after the deadline (15 s network grace); attempts left open are submitted by pg_cron every minute, or when the student reopens the exam.
- Students work only through RPCs that never return correct answers; marks stay hidden until results are visible.
- MCQ marked on submit; written answers marked by the batch mentor (0..question marks, feedback), each grading audit-logged; totals and pass/fail computed in SQL.
- **No proctoring, tab-switch detection or cheating prevention** is implemented or claimed.

Pages: mentor `/academics/exams`, `/academics/exams/bank`, `/academics/exams/[id]`, `/academics/exams/attempts/[id]`; student `/student/exams`, `/student/exams/[id]` (timer on the server clock, auto-save, result with per-question feedback).

## M. Security monitoring — Completed

Schema (`20261210000100_security_monitoring.sql`): `security_events`, `app_error_logs` (admins read; nobody writes from the browser, the server writes with the service key through `log_security_event` / `log_app_error`).
- Recorded: login success, failure, inactive account, blocked device, logout, password change, admin "end sessions". The typed email is stored only as a salted SHA-256 hash for failures on unknown accounts; IP addresses are hashed. Passwords, tokens, keys and JWTs are never passed in, and `scrub_text` removes anything that looks like one from error messages and details.
- Suspicious activity: 5 failures for one account or 10 from one network within 15 minutes creates a `suspicious_activity` event and notifies admins, at most once an hour.
- App errors: unexpected database errors from server actions are logged (scrubbed, rate-limited).
- Job health: `job_health()` shows each pg_cron job's last run and failures in 7 days.
- Sessions: admins see a person's active sessions and can end them all (not their own); every user can see their recent sign-in activity on Account and sign out on all devices.
- Retention: weekly pg_cron job deletes security events older than 180 days and errors older than 90 days.
Page: `/admin/security` (Events, Errors, Jobs, Sessions tabs).

## J. Workflow automation — Completed

Schema (`20261210000200_workflow_automation.sql`): `workflow_rules` (8 fixed workflows; admins can change only on/off, interval and numeric settings), `workflow_runs` (log), `workflow_deliveries` (one row per reminder sent: duplicate prevention).
- Triggers: admission still pending, assignment due soon and not submitted, class starting soon, submissions waiting for review, fee/installment due or overdue (amounts only from fee records), certificate eligibility, internship report missing for 7 days, support ticket waiting for the requester or unassigned.
- Scheduling: pg_cron `briwon-workflows` every 15 minutes runs each enabled workflow whose interval has passed; "Run now" for admins.
- Retry: a failed run is retried after 15, 30, 60 … minutes up to `max_retries`; then admins get one "Workflow failing" notification.
- Channel is fixed to in-app. **No email, SMS or WhatsApp is sent**; adding a provider needs configuration and your approval first.
- Only "Class reminder" starts on (it replaces the earlier `briwon-session-reminders` job). Everything else starts off.
Page: `/admin/workflows`.

## L. Backup & recovery — Documented
See [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md). No code in the app changes; two read-only scripts in `scripts/backup/`. No restore was run.

## E. Digital library — Completed

Schema (`20261211000100_digital_library.sql`): `library_items`, `library_item_versions`, `library_downloads`, private bucket `library-files` (`<item_id>/<file>`, 10 MB, same file types as the rest of the portal). Reuses: courses, modules, batches, `my_taught_course_ids`, `my_enrolled_batch_ids`; new helper `my_enrolled_course_ids`. Existing `module_resources` (course links) stay as they are.
- Item = file or https link; category, tags (max 10), course (or all courses), optional module and batch (checked to belong to the course).
- Status draft → pending_approval → published → archived. Mentors can only save drafts or send for approval, only for courses they teach; admins publish, send back with a note, archive. Uploader is notified.
- New file version keeps the old file and a history row (staff only). Students never see drafts, archived items or old versions.
- Opening goes through `/api/library/<id>` → `record_library_download()` (checks access, logs, counts) → 60-second signed URL created with the user's own session, so Storage policies check again. Admins and the uploader see who opened it.
- Storage: read only the current file of an item you can see (staff: also older versions and their own fresh uploads); upload only staff, into an item folder.
Pages: `/library` (search, category, course, tag, status filters), `/library/[id]`.

## F. Student portfolio — Completed

Schema (`20261211000200_student_portfolio.sql`): `portfolios` (one per student), `portfolio_items`. Reuses students.skills, approved certificates and approved project submissions.
- Private by default. Public only when the student ticks consent (`set_portfolio_visibility('request', true)`, records `consent_at`) AND an admin approves (`review_portfolio`). Staff cannot consent for a student; a check constraint refuses a public status without consent.
- Any content change on a public page sends it back to review. The student can withdraw at any time (instantly private, consent cleared). Admin can hide with a reason, or allow again.
- E-mail addresses and phone numbers are refused in all public text (database + form).
- Public page `/p/<slug>` reads only `public_portfolio(slug)`: display name, headline, about, chosen skills, approved certificates (course, number, date, grade, verify link), visible items (approved Briwon projects marked). Never e-mail, phone, address, date of birth, student code, fees, attendance, marks, resume or photo.
- Mentors can read portfolios of students they teach; other students cannot.
Pages: `/student/portfolio`, `/admin/portfolios`, public `/p/[slug]`.

## G. Staff (mentor) management — Completed

Schema (`20261212000100_staff_management.sql`): `staff_profiles` (1:1 with trainers), `staff_leave`; functions `staff_workload()`, `sessions_during_leave()`; `session_conflicts` / `class_sessions_guard` now also refuse new classes for a mentor on approved leave.
- Staff permissions are separate from student permissions: HR fields are not on `trainers` (which students can read for mentor names) but in `staff_profiles`, readable only by admins and the mentor themself. Students have no policy on either table.
- A mentor edits only bio, skills and qualifications; employment type, joining date, experience, weekly hour limit and admin notes are admin-only (enforced by a trigger, not just the form).
- Leave: mentor requests (pending) or cancels; admins approve or reject (reason required); admins can also record approved leave. Overlapping leave is refused. Notifications both ways; audit-logged.
- Workload (admin only): batches, classes and hours this week vs the weekly limit, submissions waiting for review, open assigned tickets, leave days in the next 30 days.
Pages: `/admin/staff` (Team & workload, Leave), `/trainer/staff`.

## H. Inventory and assets — Completed

Schema (`20261212000200_inventory_assets.sql`): `assets`, `asset_assignments` (one open assignment per asset), `asset_maintenance`; functions `assign_asset`, `return_asset`, `asset_maintenance_open/close`, `my_assets`.
- Tag AST-YYYY-NNNN generated by the server; serial numbers unique; status `assigned` / `maintenance` only changes through assign/return/repair, so it always matches the records.
- **Purchase date, price, warranty, supplier and invoice are optional and empty by default**; the UI shows "Not recorded". Warranty cannot end before the purchase date. Repair cost is optional too.
- Admins manage everything. A mentor or student sees only equipment assigned to them (via `my_assets`, without prices or suppliers) on the Account page and gets a notification when it is issued.
- All three tables are audit-logged.
Pages: `/admin/assets`, `/admin/assets/[id]`; "Academy equipment with you" on `/account`.

## I. Advanced reports and exports — Completed

No schema change. `src/lib/reports.ts` is the registry: each report lists the roles that may export it and the column whitelist per role; `src/lib/report-data.ts` reads rows with the caller's own session (RLS limits rows); `/api/export/[report]?format=csv|xlsx|pdf` checks the role (403 otherwise), cuts columns, logs the export (`audit_logs`, action `export`, with format, role and row count) and streams the file.
- Admin: 14 reports, including the new exam results, support tickets (no message text), library usage, asset register ("not recorded" for missing purchase data) and mentor leave.
- Mentor: students (no e-mail/phone), attendance, attendance summary, submissions, exam results, points (their batches only).
- Student: their own attendance, assignments and points, without other students' identifiers.
- Excel files are written by a small built-in writer (`src/lib/xlsx.ts`, no new dependency); cells are never formulas. PDF is a landscape table (first 1,500 rows; Excel for more). CSV keeps the formula-injection guard.
Pages: `/admin/reports` (all), `/reports` (mentor "Reports", student "Download my records").

## N. Gamification — Completed

Schema (`20261213000100_gamification.sql`): `badges`, `student_badges`, `gamification_prefs`; pg_cron `briwon-badges` hourly. The existing points system (rules, ledger, mentor requests, admin adjustments with reasons, reversals) already meets "verified activities / audited corrections / no self-awarding" and is unchanged.
- Six badge definitions (points, attendance, on-time approved assignments, online exams passed, approved projects, certificate). **All start switched off**; admins review name/threshold and switch them on. What a badge measures cannot be changed.
- Awards only by `award_badges_internal()` from verified records, once per student and badge, with evidence (value vs threshold). No insert policy: nobody can award a badge by hand and students cannot claim one. Admin revoke/restore needs a reason and is audit-logged; a revoked badge is not re-awarded.
- Leaderboard per batch is opt-in (default off), shows first name + last initial and points in the last 30 days; visible only to the batch, its mentors and admins.
Pages: badges and leaderboard on `/student/points`; `/admin/points/badges`.

## Not done yet
All of B–N are built. Open decisions for the academy are listed in FEATURE_STATUS.md (run SAFE files, verify backups, switch on badges and workflows, real library content). Nothing in this round sends SMS, WhatsApp or email; all reminders are in-app.

## Rollback
Each migration ends with manual rollback notes. Nothing existing was dropped, so rolling back only removes the new objects.
