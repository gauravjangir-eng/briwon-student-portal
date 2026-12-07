# Implementation plan (15 phases)

Written after the audit in [PROJECT_AUDIT.md](./PROJECT_AUDIT.md). Most phases were already delivered by earlier PRs (#1–#49); this plan records, per phase, what exists, what this round changes, and what is left. Every database change is an **additive** migration (new tables/functions only, `if not exists`, no drops of existing objects, RLS on), handed to Parth as a SAFE SQL file for the Supabase SQL editor.

| Phase | Scope | State before | This round | Left |
| --- | --- | --- | --- | --- |
| 1 | Project and security audit | – | 6 documents written | – |
| 2 | Database, auth, roles | done (RLS on 59/59 tables, role guard, MFA, device lock) | RLS for 4 new tables, tested per role | – |
| 3 | Admin / Trainer / Student dashboards | done (real data, empty states) | student profile shows lesson progress | – |
| 4 | Admission and enrollment | done | – | – |
| 5 | Courses, batches, LMS | modules + resources only | **lessons, draft/publish, lesson progress, continue learning, lesson page with embedded video** | academy must add real lesson content (draft until approved) |
| 6 | Attendance | done (popup, server time, 0–14/15–30/>30, WiFi/GPS, corrections, audit, export) | – | – |
| 7 | Assignments and projects | done (4 mini + capstone, reviews, history) | – | – |
| 8 | Performance analytics | done | – | – |
| 9 | Manual fees | done (no gateway) | **installment plan with due dates and computed status** | – |
| 10 | Certificates | done (eligibility, approve, number, QR, verify, revoke) | **decline with reason + history + notification** | – |
| 11 | Internship and placement | done | – | real company / placement data comes only from staff |
| 12 | Free Briwon AI | done (rule-based + KB); knowledge expansion in open PR #51 | – (not duplicated) | merge PR #51 |
| 13 | Notifications and announcements | done | **"New lesson" notification** | email delivery needs Gmail SMTP credentials (optional) |
| 14 | Settings, audit logs, hardening | done | installments audit-logged, decline logged | CSP header after domain is final |
| 15 | Testing and deployment prep | – | new unit + DB + browser tests, build, docs, SAFE SQL | Parth runs the SQL, merges, checks production |

## Order of work in this round

1. Migrations: `20261207000100_lessons_progress.sql`, `20261207000200_fee_installments.sql`, `20261207000300_certificate_rejections.sql`.
2. Types (`src/lib/database.types.ts`), validation (`lessonSchema`, `installmentSchema`), server actions (`src/lib/actions/lessons.ts`, `finance.ts`, `outcomes.ts`).
3. Pure logic with unit tests: `src/lib/lms.ts`, `src/lib/domain/installments.ts`.
4. Pages: admin course page (lessons), student course page + lesson page, student profile card, admin fee page + student fee page (installments), certificate overview + student certificate page (decline).
5. Tests: unit, database integration (`tests/integration/lms-fees.test.ts`), browser end-to-end (`/mnt/project-files/erp-lms-complete/lms-fees-e2e.cjs`), lint, typecheck, production build.
6. One PR from `claude/project-thread-p08b1a`, SAFE SQL in project files.
