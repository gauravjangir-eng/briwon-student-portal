# Security audit

Date: 7 Dec 2026. Scope: application code, Supabase migrations (RLS, functions, storage), configuration and dependencies at `main` (`8810bdb`) plus this round's changes. Checked on a local Supabase stack; production was not accessed.

## Result
No critical or high issues found. RLS is on for **63 / 63** tables, the service-role key is server-only, no secrets are in the repository, `npm audit --omit=dev` reports **0 vulnerabilities**, and no payment gateway code exists.

## Checks

| Area | Finding | Status |
| --- | --- | --- |
| Row Level Security | Enabled on every table in `public` (verified with `pg_tables.rowsecurity`). Migration `20261201000100` refuses to grant table access if any table lacks RLS | OK |
| Policies | Students: own rows only (`my_student_id()`). Trainers: students/batches from `batch_trainers` only; no fees, no placement staff notes. Admin: all. Integration tests cover isolation, IDOR (other student's id), role escalation | OK |
| Anonymous access | No table grants to `anon`. Public pages use security-definer functions (`verify_certificate` returns name, course, grade, dates, status only; rate limited) | OK |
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

## Round 2 (12 Dec 2026)
Checked on a local Supabase built from all migrations; production was only read, never changed. 110 / 110 database security tests passed before the fixes, 114 / 114 after. `npm audit --omit=dev`: 0 vulnerabilities. No secrets in the repository.

Fixed in this round:
- **Lesson videos and CSP**: the Content-Security-Policy had no `frame-src`, so YouTube / Vimeo / Drive lesson players were blocked. Only those three players are now allowed.
- **Signed-out visitors (`anon`)**: tables added after 27 Nov had picked up Supabase's default grants to `anon` (RLS still returned nothing). All table and function access for `anon` is removed except `verify_certificate` and `public_portfolio`, and future tables/functions no longer get it by default (`20261215000100`). Tested in `tests/integration/anon-lockdown.test.ts`.
- **Rate limits**: the referral and certificate-number forms now read the visitor's IP the same trusted way as sign-in and the join form. Briwon AI's limit (40 questions / 5 minutes) is counted in the database (`assistant_rate_check`), so it holds across all server instances.
- **Join form**: gives the same answer whether or not the email already has a login, so it cannot be used to find out who is on the portal.
- **CI**: the database security tests now run on every pull request (job "Database security tests").

Still needs Parth (settings, not code): make the GitHub repository private, protect `main` with required checks, turn on Dependabot security updates, Supabase leaked-password protection and minimum password length 8, MFA for every admin, rotate any key ever pasted in chat.
