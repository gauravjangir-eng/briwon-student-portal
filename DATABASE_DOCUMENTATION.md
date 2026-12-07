# Database documentation

Supabase Postgres, schema `public`. **63 tables** after this round (59 existing + 4 new: `lessons`, `lesson_progress`, `fee_installments`, `certificate_decisions`), all 63 with Row Level Security enabled (checked on the local database). Migrations live in `supabase/migrations/` and run in file-name order. The database is the source of truth for every business rule; the app only shows previews.

## How the proposed names in the master prompt map to existing tables

The prompt listed proposed tables "not to duplicate". This is how each maps; nothing was duplicated.

| Proposed | Existing table(s) used |
| --- | --- |
| profiles, user_roles | `profiles` (`role` column: admin / trainer / student; guarded by trigger) |
| students, trainers | `students`, `trainers` |
| admissions | `students` (admission fields + `admission_date`, `status`) and `admit_student()`; `access_requests` for the public join form |
| courses, course_modules | `courses`, `modules`, `module_resources` |
| lessons | **`lessons`** (new) and **`lesson_progress`** (new) |
| batches, batch_enrollments | `batches`, `batch_trainers`, `enrollments` |
| class_sessions, attendance | `class_sessions`, `attendance`, `attendance_history`, `attendance_correction_requests`, `check_in_attempts`, `academy_networks`, `leave_requests` |
| assignments, assignment_submissions, assignment_reviews | `assignments`, `submissions` (review fields on the row), `submission_history` |
| projects, project_submissions | `projects`, `project_submissions`, `project_submission_history`, `project_teams`, `project_team_members` |
| assessments, assessment_results | `assessments`, `assessment_results`, `assessment_result_history` |
| fee_records, fee_transactions | `fees`, `payment_records` (append-only), `fee_waiver_history` |
| fee_installments | **`fee_installments`** (new) |
| certificates | `certificates`, `certificate_events`, `certificate_verification_attempts`, **`certificate_decisions`** (new) |
| internships, internship_tasks, internship_reports | `internships`, `internship_tasks`, `internship_reports`, `internship_updates`, `mock_interviews` |
| placement_applications | `placements`, `placement_interviews` |
| notifications, announcements | `notifications` (`read_at`), `announcements` |
| ai_knowledge_documents | `assistant_kb_entries` (admin-editable) + verified knowledge in code (`src/lib/ai/academy-kb.ts`) |
| audit_logs | `audit_logs` (generic trigger + `log_action()`) |
| (extra, already built) | `academy_settings(_history)`, `points_*`, `referral_codes`, `referrals`, `account_devices`, `device_requests`, `student_documents`, `id_counters`, `leads`, `lead_activities` (kept, not used by the UI) |

## Relationships (foreign keys)

```
auth.users ─ profiles ─┬─ students ─┬─ enrollments ─┬─ fees ─┬─ payment_records
                       │            │   (course,     │        ├─ fee_waiver_history
                       │            │    batch)      │        └─ fee_installments (new)
                       │            │                ├─ certificates ─ certificate_events
                       │            │                └─ certificate_decisions (new)
                       │            ├─ attendance ─ attendance_history       (per class_session)
                       │            ├─ submissions ─ submission_history      (per assignment)
                       │            ├─ project_submissions ─ …_history       (per project)
                       │            ├─ assessment_results ─ …_history        (per assessment)
                       │            ├─ lesson_progress (new)                 (per lesson)
                       │            ├─ internships ─ internship_tasks / _reports / _updates
                       │            ├─ placements ─ placement_interviews
                       │            └─ points_transactions, referrals, student_documents, leave_requests
                       └─ trainers ─ batch_trainers ─ batches ─ courses ─ modules ─┬─ module_resources
                                                         │                         └─ lessons (new)
                                                         └─ class_sessions, assignments, projects, assessments, announcements
```

## New tables in this round

### `lessons` (migration `20261207000100_lessons_progress.sql`)
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| module_id | uuid → modules, on delete cascade | |
| title | text, 2–150 chars | |
| summary | text ≤ 500 | optional |
| content | text ≤ 20 000 | plain-text notes |
| video_url, resource_url | text, must start with http(s):// | optional |
| duration_minutes | int 1–600 | optional |
| position | int > 0, unique per module (deferrable) | order |
| status | `draft` (default) / `published` | students see published only |
| published_at | timestamptz | set by trigger on publish, cleared on draft |
| created_by, created_at, updated_at | | `updated_at` set by trigger |

RLS: **select** admin; trainer of any batch of the course (drafts too); student enrolled (active/completed) in the course, published only. **insert/update/delete** admin only. Trigger `lessons_notify_publish` sends an in-app `course_material` notification to actively enrolled students when a lesson becomes published.

### `lesson_progress`
| Column | Type | Notes |
| --- | --- | --- |
| student_id | uuid → students, cascade | PK part |
| lesson_id | uuid → lessons, cascade | PK part (one tick per lesson) |
| completed_at | timestamptz | always the **server** time (trigger overwrites what the browser sends) |

RLS: **select** admin, the student, trainers of the student; **insert** the student only, for themselves, only for a published lesson they can see; **delete** the student (untick); no update.

### `fee_installments` (migration `20261207000200_fee_installments.sql`)
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| fee_id | uuid → fees | |
| position | int 1–60, unique per fee | installment number |
| label | text ≤ 80 | optional, e.g. "At admission" |
| amount | numeric(12,2) > 0 | |
| due_date | date | |
| notes | text ≤ 500 | |
| created_by, created_at, updated_at | | |

Guard trigger: the sum of a fee's installments can never exceed `total_amount − waived_amount` (error 23514). Audit trigger on insert/update/delete. RLS: **select** admin and the student who owns the fee; **write** admin only; trainers see nothing (same as fees). Installments never mark anything paid: status is computed in `src/lib/domain/installments.ts` by covering due dates oldest-first with `fees.amount_paid` (which comes only from manual `payment_records`).

### `certificate_decisions` (migration `20261207000300_certificate_rejections.sql`)
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| enrollment_id | uuid → enrollments | |
| student_id | uuid → students | |
| decision | `rejected` | |
| reason | text 5–1000 chars | required |
| decided_by, decided_at | | |

Written only by `reject_certificate(p_enrollment, p_reason)` (security definer, admin only, refuses an already issued certificate, writes the audit log, notifies the student). RLS: **select** admin, the student, the student's trainers; no direct writes.

### New functions
`my_course_ids()`, `my_taught_course_ids()`, `lesson_course_id(module)` (RLS helpers, not callable by `anon`), `lesson_progress_server_time()`, `lessons_touch()`, `lessons_notify_publish()`, `fee_installments_guard()`, `reject_certificate(uuid, text)`.

## Rules every migration follows
- Additive only: `create table if not exists`, `create or replace function`; `drop policy/trigger if exists` only on the **new** tables, so re-running is safe.
- RLS enabled in the same migration as the table; explicit grants to `authenticated` and `service_role`, none to `anon`.
- Check constraints for lengths, ranges and URL shape; foreign keys and indexes on every lookup column.
- Rollback for each new migration is written in its header (drop the new objects; existing data is untouched).
