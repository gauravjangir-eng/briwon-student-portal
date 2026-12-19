# Security audit

Date: 7 Dec 2026. Scope: application code, Supabase migrations (RLS, functions, storage), configuration and dependencies at `main` (`8810bdb`) plus this round's changes. Checked on a local Supabase stack; production was not accessed.

## Result
No critical or high issues found. RLS is on for **63 / 63** tables, the service-role key is server-only, no secrets are in the repository, `npm audit --omit=dev` reports **0 vulnerabilities**, and no payment gateway code exists.

## Review of 19 Dec 2026 (authorization, backup, rollback, architecture, security, edge cases)

Checked on a local Supabase stack built from every migration, plus the running portal in a browser. Production was not accessed.

**Fixed in this round** (migration `20261219000100_harden_privileges.sql`, `src/lib/actions/auth.ts`, `src/middleware.ts`):

| # | Finding | Severity | Fix |
| --- | --- | --- | --- |
| 1 | The public key (`anon`, no sign-in) still had every privilege, including `TRUNCATE`, on ~50 tables added after 1 Dec. RLS blocked the rows, so nothing leaked, but `TRUNCATE` is not checked by RLS. The earlier row "No table grants to anon" was no longer true | Medium | anon now has no table or sequence access; future tables too |
| 2 | Signed-in users had `TRUNCATE` / `REFERENCES` / `TRIGGER` on most tables | Medium | Only select / insert / update / delete remain; RLS decides the rows |
| 3 | 93 security-definer functions were callable without signing in (each checked the caller itself, but some answered yes/no questions such as "is this student in this batch") | Low | anon can call only `verify_certificate` and `public_portfolio`; signed-in users keep exactly what they had |
| 4 | A student or mentor could clear `must_change_password` with a direct API call and keep the password the admin generated | Medium | New trigger `profiles_password_flag_guard`: only an admin or the server clears it, after the password really changed |
| 5 | Edge case: the Content-Security-Policy had no `frame-src`, so every embedded lesson video (YouTube, Vimeo, Drive) was blocked by the browser | Bug | `frame-src` allows exactly the three players the portal builds links for |

Tests: `tests/integration/security-hardening.test.ts` (new) and an updated check in `devices.test.ts`. Browser check: lesson video loads with no CSP errors; a student with a generated password is sent to Set password, and after saving goes to the dashboard.

**Checked, no change needed:** every server action and API route checks the role on the server before touching data; RLS is on for all tables and every security-definer function pins `search_path`; per-account login lock after wrong passwords; one-device lock; join/referral/verify forms are rate limited; open-redirect guard on `next`; signed 60-second file URLs; `npm audit --omit=dev` 0 vulnerabilities.

**Backup and rollback:** backups are documented in `BACKUP_AND_RECOVERY.md` (still unverified on production). New `ROLLBACK.md` covers Vercel instant rollback, undoing a migration, and fixing one record from the audit log. Because merging a migration now applies it to production automatically, take a backup before merging any PR that touches `supabase/migrations/`.

**Still needs Parth (Supabase dashboard):** see Recommendations below, plus: Authentication → Sessions, set an inactivity timeout (for example 8 hours) if the plan allows it; Authentication → Attack protection, turn on CAPTCHA if bots ever hit the login, because Supabase's own sign-in endpoint can be called directly and only has Supabase's rate limits, not the portal's account lock.

## Checks (7 Dec 2026)

| Area | Finding | Status |
| --- | --- | --- |
| Row Level Security | Enabled on every table in `public` (verified with `pg_tables.rowsecurity`). Migration `20261201000100` refuses to grant table access if any table lacks RLS | OK |
| Policies | Students: own rows only (`my_student_id()`). Trainers: students/batches from `batch_trainers` only; no fees, no placement staff notes. Admin: all. Integration tests cover isolation, IDOR (other student's id), role escalation | OK |
| Anonymous access | No table grants to `anon` (true again from 19 Dec, see above). Public pages use security-definer functions (`verify_certificate` returns name, course, grade, dates, status only; rate limited) | OK |
| Role changes | Trigger `profiles_guard`: only admins change roles; an admin cannot change their own role or deactivate themselves; the last admin can never be removed | OK |
| Service-role key | Read only in `src/lib/supabase/admin.ts` (`import "server-only"`); never `NEXT_PUBLIC_`; `env.ts` refuses a secret key placed in a public variable; `/api/health` shows yes/no, never values | OK |
| Secrets in git | `.env*` ignored except `.env.example` (placeholders). History searched for JWTs, `sb_secret_`, `sk-ant-`: only test fixtures with fake values | OK |
| Authentication | Supabase Auth; public sign-up off (join requests need admin approval); passwords never stored or shown by the portal; temporary passwords force a change at first sign-in; MFA enforced when enrolled (middleware → `/mfa`); one-device lock for students/mentors | OK |
| Session handling | `@supabase/ssr` cookies, JWT verified with `getClaims()`; deactivated users blocked by `profiles.is_active` on every request | OK |
| Server-side authorization | Every server action calls `requireRole`/`requireStudent` before touching data, then RLS checks again. Admin preview of student/mentor panels is read-only | OK |
| Input validation | zod schemas for every form; database check constraints for lengths, ranges, URL shape, amounts | OK |
| Attendance integrity | Check-in only through `student_check_in(_verified)`: server time, enrolled batch, valid scheduled session, one per session, WiFi IP read from Vercel headers (`x-real-ip`) by the server, GPS read once (no tracking). Login never marks attendance | OK |
| Money | Payments append-only (void with reason), cannot exceed balance; waivers need a reason and keep history; installments cannot exceed the payable fee; all audit-logged. No card numbers/CVV stored; no gateway | OK |
| Storage | 3 private buckets; first folder = owner id checked by storage policies; 10 MB limit and allowed MIME types in bucket settings and in the app; files served by short-lived signed URLs from `/api/files` after an access check | OK |
| Audit log | `audit_trigger` on profiles, students, trainers, courses, batches, enrollments, attendance, submissions, results, project submissions, fees, payments, certificates, placements, settings, documents, **fee_installments** (new); `log_action` for role changes, invites, certificate decisions. No passwords or secrets logged | OK |
| Briwon AI | Rule-based, no paid API key required. Answers about people/records come only from the signed-in user's own RLS-scoped queries; never searches the web for portal people. Unknown → "not available, ask an admin/mentor" | OK |
| Security headers | `X-Frame-Options: DENY`, `nosniff`, strict referrer, HSTS, Permissions-Policy (mic/geo self only), `X-Powered-By` off | OK |
| CSV export | Formula injection neutralised | OK |
| Open redirect | Login `next` limited to same-site paths | OK |
| Dependencies | `npm audit --omit=dev`: 0 vulnerabilities. `postcss` pinned via `overrides` | OK |

## New in this round, security-relevant
- `lessons`: students see only **published** lessons of their own course; drafts are invisible (tested: student gets nothing for a draft id and the lesson page shows not-found).
- `lesson_progress`: a student can tick only for themselves and only a published lesson they can see; the completion time is forced to server time; no update policy (tested).
- Lesson videos: only `https` YouTube / Vimeo / Google Drive links are embedded, rebuilt from a validated id (`embeddableVideo`), so a stored link cannot inject an arbitrary iframe URL; any other link opens in a new tab with `rel="noopener noreferrer"`.
- `fee_installments`: admin-only writes, student reads own, trainers none; plan cannot exceed payable fee (tested).
- `certificate_decisions`: written only by an admin-only security-definer function; students cannot insert (tested).

## Recommendations (need Parth's action or approval)
1. **Supabase Auth settings** (dashboard): turn on leaked-password protection and a minimum password length of 8+; keep "Allow new users to sign up" **off**.
2. **MFA for admins**: the portal supports it; ask each admin to enrol (Account → Two-step sign-in).
3. **Content-Security-Policy**: add once the final domain and the video hosts in use are confirmed (YouTube, Vimeo, Google Drive would be listed in `frame-src`).
4. **Backups**: use a Supabase plan with daily backups before storing real student data; test a restore once.
5. **Rotate any key** that was ever pasted into chat or committed elsewhere (Supabase → Project Settings → API Keys). Never paste keys into chat.
