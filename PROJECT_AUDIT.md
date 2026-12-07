# Project audit: Briwon Academy portal (ERP + LMS + AI)

Audit date: 7 Dec 2026. Method: read the repository at `main` (`8810bdb`, PR #49), ran every check below against a **local** Supabase stack started from the repository's 34 migrations and demo seed. Production (Supabase project "briwon-staging", Vercel) was **not** touched; nothing was read from or written to it.

Classification used in this document and in [FEATURE_STATUS.md](./FEATURE_STATUS.md):
**EXISTING / WORKING** (built and tested) · **INCOMPLETE** (built, a part is missing) · **MISSING** (not built) · **NEEDS APPROVAL** (blocked on a decision, account, secret or real data from the academy).

## 1. Stack and structure

| Item | Finding |
| --- | --- |
| Framework | Next.js **15.5.29** (App Router, server components, server actions), React **19.1**, TypeScript 5 (strict), Tailwind CSS **4** |
| Backend | Supabase: Auth, Postgres (59 tables before this work, 137 functions), Storage (3 private buckets), Row Level Security on every table, `pg_cron` for daily jobs |
| Other libraries | zod 4 (validation), recharts (charts), pdf-lib + qrcode (receipts, certificates), nodemailer (optional Gmail SMTP), sonner (toasts), Radix dialog/dropdown, lucide icons, Vercel Analytics + Speed Insights |
| Tests | vitest: unit tests in `src/**`, database/RLS integration tests in `tests/integration` (local stack only) |
| Hosting | Vercel (`vercel.json`: region `syd1`, fluid compute). `/api/health` reports configuration without values |
| Package manager | npm (`package-lock.json`), Node ≥ 20.9 |

Folders: `src/app/(portal)/{admin,trainer,student,academics,students,announcements,notifications,account}` (role areas), `src/app/{login,join,mfa,set-password,forgot-password,verify,refer}` (public/auth pages), `src/app/api/{assistant,certificates,export,files,health,receipts}`, `src/lib/actions/*` (all writes, zod-validated server actions), `src/lib/ai/*` (Briwon AI), `src/components/*`, `supabase/migrations/*`.

## 2. Baseline checks (before any change)

| Check | Result |
| --- | --- |
| `npm ci` | pass |
| TypeScript `tsc --noEmit` | pass, 0 errors |
| ESLint | pass, 0 warnings |
| Unit tests | **212 / 212** pass (26 files) |
| Database integration tests (RLS isolation, role escalation, attendance timing, fees, certificates, storage, devices) | **45 / 45** pass on a fresh local database |
| RLS enabled on every `public` table | yes (59 / 59). Two tables have RLS on and **no** policies on purpose (`id_counters`, `certificate_verification_attempts`): only security-definer functions use them |
| Storage buckets | `student-files`, `course-files`, `admin-files`: all **private**, signed URLs only |

## 3. Roles and authorization

- Roles live in `profiles.role` (`admin`, `trainer`, `student`). "Mentor" in the UI is the `trainer` role.
- Every page area is guarded on the server (`requireRole`, `requireStudentPage`, `requireTrainerPage`), the middleware refreshes the session and enforces MFA where enrolled, and RLS repeats every rule in the database. A trigger stops anyone but an admin from changing a role; the last admin cannot be removed.
- Trainers are scoped by `batch_trainers` (helpers `trainer_teaches_batch`, `my_taught_student_ids`). Students are scoped by `my_student_id()`.
- One-device sign-in for students and mentors (`account_devices`), usernames, join requests with admin approval, admin panel preview (read-only) all exist.

## 4. Feature inventory against the master prompt

| Spec section | Status | Evidence |
| --- | --- | --- |
| 6. Role-based access (Admin / Trainer / Student) | WORKING | separate nav, layouts, RLS; 45 integration tests |
| 7. Admission and enrollment | WORKING | `admit_student`, Student ID `BRI-YYYY-NNNN` from `id_counters`, duplicate email blocked (unique + check), login created at once or by invitation, student sets own password, no plain-text passwords |
| 8. Courses, modules, batches | WORKING | courses ADM-3M, PDM-4M, MCM-5M, DCM-6M were given to Parth as a SAFE insert (`ON CONFLICT DO NOTHING`); modules, module resources, batches, trainer assignment, enrollment, transfer, withdraw |
| 8. **Lessons inside modules, lesson progress, "continue learning"** | **MISSING → built in this round** | see §6 |
| 9. Attendance (popup, Punch In, server time, 0–14 / 15–30 / >30, duplicates, corrections with reason, audit, export, %) | WORKING | `student_check_in(_verified)`, `attendance_history`, WiFi/GPS rules (admin-configured), punch popup; login never marks attendance |
| 10. Assignments, submissions, reviews, 4 mini-projects + capstone | WORKING | statuses, history, late policy, team projects, mentor per project |
| 11. Performance analytics | WORKING | admin/trainer/student dashboards and reports from real rows; empty states when no data |
| 12. Manual fees (no gateway) | WORKING | totals, paid, balance, append-only payments, void with reason, waivers with reason/history, receipts PDF, overdue list. Methods are labels only (cash, UPI, bank transfer, card on POS machine, cheque, other) |
| 12. **Installments with due dates** | **MISSING → built in this round** | only one due date per fee existed |
| 13. Certificates (8 rules, grades, admin approval, number, QR, public verify, revoke) | WORKING | `certificate_eligibility`, `approve_certificate`, `verify_certificate` (anon sees name, course, grade, dates, status only) |
| 13. **Admin rejects with reason** | **MISSING → built in this round** | only approve and revoke existed |
| 14. Internship and placement | WORKING | internships, weekly tasks/reports, final evaluation, resume/portfolio, mock interviews, placements with rounds, application and offer status; no placement guarantees |
| 15. Free Briwon AI | WORKING (rule-based, no paid API) | `src/lib/ai/*`: matcher, academy KB, admin-editable `assistant_kb_entries`, role-aware live answers, voice; more knowledge in open PR #51 (other thread) |
| 16. Notifications and announcements | WORKING | `notifications` with `read_at`, notification center, announcements, daily alerts via `pg_cron`; email is optional (Gmail SMTP, needs Parth's credentials in Vercel) |
| 16. **New course material notification** | **MISSING → built in this round** | |
| 17. Settings and audit logs | WORKING | `academy_settings` with history, WiFi, assistant knowledge, points rules; `audit_logs` via trigger on sensitive tables (no passwords or secrets stored) |
| 19. Supabase security | WORKING | see [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) |
| 20. Storage | WORKING | private buckets, folder-owner policies, type/size checks, signed URLs from `/api/files` |
| Payment gateway | **NOT PRESENT (correct)** | no gateway SDK, checkout or payment API anywhere. A search for razorpay, stripe, payu, cashfree, phonepe and paypal finds no dependency and no code; the only hit is the voice assistant mapping the spoken words "PhonePe / GPay" to the manual **UPI** label |

## 5. Problems found

| # | Problem | Severity | Action |
| --- | --- | --- | --- |
| 1 | No lessons inside modules; students could not track or continue learning | Spec gap | Built (`lessons`, `lesson_progress`) |
| 2 | Fees had a single due date; no installment schedule | Spec gap | Built (`fee_installments`) |
| 3 | Certificates could only be approved or revoked, not declined with a reason | Spec gap | Built (`certificate_decisions`, `reject_certificate`) |
| 4 | Students got no notice when new course material appeared | Spec gap | Built (trigger on publish) |
| 5 | `src/lib/database.types.ts` was missing `academy_networks` | Cosmetic (code uses `any`-free queries elsewhere) | Left as is; new tables added by hand in the same format |
| 6 | Repeating the database integration suite on the same database fails two tests (certificate already issued, payment already recorded) | Test hygiene, not a product bug | Documented: run on a freshly started local database |
| 7 | Several old open PRs (#4, #6, #13, #14, #15) are stale relative to `main` | Housekeeping | Listed for Parth; not touched |
| 8 | No Content-Security-Policy header | Hardening | Recommended in SECURITY_AUDIT.md (needs final domain list) |

No broken pages, runtime errors, exposed secrets or RLS holes were found in this audit.

## 6. What this round adds (summary; details in FEATURE_STATUS.md)

- **LMS lessons**: admin adds lessons (notes, video link, material link, duration, position) to any module; lessons start as **draft** and only published lessons reach students. Students get a progress bar, a "Start / Continue" button, per-module ticks and a lesson page (YouTube/Vimeo/Drive video plays inside the portal). Trainers and admins see each student's lesson progress on the student profile.
- **Fee installments**: admin plans installments (amount + due date) under each fee; the database refuses a plan above the payable fee; statuses (Paid, Part paid, Due soon, Overdue, Upcoming) are worked out from the manually recorded payments. Students see their own plan.
- **Certificate decline**: admin declines with a reason; the student sees the reason and is notified; history kept; approval later still possible.
- **New lesson notifications** to actively enrolled students.
