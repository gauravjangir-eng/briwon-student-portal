# Final pre-deployment audit

Run on 28 Nov 2026 against branch `claude/project-thread-3nzqxh` (local commit `72c334d` plus this report), local Supabase in Docker. Everything marked **Verified** was checked in this audit run, by script or in the browser. Nothing was reset, deleted, pushed or deployed.

> **Update 29 Nov 2026: the open issues from this audit have been fixed.** See **§0** for what changed and how it was verified; §4, §6, §7 and §8 are updated to match. Sections 1–3 and 5 describe the original audit run.

## 0. Fixes after the audit (29 Nov 2026)

Commits `7c07fa4`, `ae2bf26` and the two-step sign-in commit on the same branch. Still local only: nothing pushed or deployed, no data reset or deleted, only TEST records used.

| # | Issue | What was done | Verified |
| --- | --- | --- | --- |
| 1 | Uploads over 4.5 MB would fail on Vercel | Files now go **straight from the browser to Supabase Storage** with the user's own sign-in, then the form sends only the file's path. The server re-checks that the file is in that user's own folder for that record, exists, is ≤ 10 MB and has an allowed type, and deletes it if not. Storage's own rules (private buckets, owner folders, 10 MB) are unchanged. Vercel's body limit was **not** raised. Used by all 9 upload forms (documents, admission, assignment briefs, submissions, projects, internship reports, resume, fee waivers). | 6 MB student document, 6 MB admission document, 5 MB assignment brief and 7 MB submission all saved and downloadable; 11 MB and `.exe` refused before upload; a file forced into another student's folder refused by Storage; a file in the wrong folder of one's own refused by the server ("The uploaded file is in the wrong place"). Works under the new CSP. |
| 2 | Points system gaps | Added **capstone approved +15** and **final assessment passed +10** (the general +5 assessment rule no longer applies to finals; changing an assessment's type swaps the rule). Points ledger added to **Reports → CSV** (date, student, points, rule and version, related record, reason, who, reversed). Everything else from §4 stays: one row per event, award only after completion/approval, reasons, actor, rule versions, admin-editable rules. | Script 8/8: capstone +15 exactly once after two approvals, nothing on submission, final +10, swap to +5 when changed to a quiz. |
| 3 | No notification when points change | Every points row now sends the student an **in-app notification** ("+5 points", "-2 points", "Points corrected: -2", or "No points deducted (your balance is already 0)") with the reason, linking to **My points**. Email is **not** sent: no email provider is configured yet (see §6). | Bonus, correction and assessment notifications checked by script. |
| 4 | Daily job needed a button press | `pg_cron` (built into Supabase, no extra cost) now runs `run_points_jobs` **every hour at :05** and `run_daily_alerts` **daily at 07:00 IST**, created by a migration so production gets it with `db push`. Both are idempotent. The dashboard button still works for an immediate run. | A temporary TEST cron job ran successfully twice and was removed; running the points job repeatedly left the ledger unchanged; both jobs listed as active after a Supabase restart. |
| 5a | No Content-Security-Policy | Strict CSP with a fresh **nonce per request**: only the app's own scripts run (`strict-dynamic`), connections only to the app and your Supabase project, no plugins, no framing, forms post only to the site. | All scripts on the sign-in page carry the nonce; no CSP errors on the admin dashboard (charts), Settings, Verify, uploads, two-step QR code. |
| 5b | No MFA for admins | **Two-step sign-in with an authenticator app (TOTP)** for any account, recommended for admins (dashboard reminder until set up). Set up / turn off on **Account**. After the password the portal asks for the 6-digit code at **/mfa**; until then every portal page redirects there and file/export/certificate downloads return 401. Turning it off needs a code-verified session. An admin can **reset** a lost authenticator under **Settings**, with a reason, recorded in the audit log. | API script 9/9 (enrol, wrong code refused, aal2 after the code, next sign-in needs a code, turn-off refused without a code). Browser on TEST Student One: set up via QR → sign out → sign in → code page → wrong code refused → right code → dashboard; downloads 401 before the code; turn off works; admin reset removed it and logged `mfa_reset`. |

Checks after all changes: ESLint clean, TypeScript clean, unit tests 26/26, production build succeeds, role access matrix **218/218**, workflow script **36/36**, points script **8/8**, two-step sign-in script **9/9**.

## 1. Results at a glance

| Check | Result |
| --- | --- |
| ESLint | **Clean** |
| TypeScript (`tsc --noEmit`) | **Clean** |
| Unit tests (`npm test`) | **26 / 26 pass** |
| Production build (`next build`, separate copy so the dev server is untouched) | **Succeeds**, 53 pages |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| Secret key in browser code | **Not found** in any of the 126 built browser files |
| Migrations on a **fresh** database | **All 20 apply cleanly**; resulting schema identical to the working one (52 tables, all with RLS, 101 table policies, 8 storage policies, 89 triggers, 3 private buckets); seed also loads. The temporary database was removed afterwards. |
| Role access: Admin, Trainer, Student, signed out, 53 pages each | **218 / 218 correct** (allowed pages load; wrong-role pages redirect 307; another batch's records 404; signed-out → sign-in) |
| Admissions, enrollment, attendance, fees, certificates (live script) | **38 / 38 pass** |
| Assignments, projects, assessments, points (live script) | **46 / 47**: the 1 "failure" is the script's own assumption (see §4), not an app bug |
| Internships and placements (live script) | **38 / 38 pass** |
| Certificate download / verification access | **17 / 17 pass** |
| Points and internship/placement pages per role | **16 / 16 pass** |
| Uploads (browser) | 3 MB PDF accepted; 11 MB rejected with "File is larger than 10 MB"; `.exe` rejected |
| Security headers, open redirect | Headers present (no framing, nosniff, referrer policy, HSTS, geolocation self only); sign-in redirect accepts same-site paths only |
| Database integration suite (`test:integration`) | **Not run**: by design it now only runs on a freshly reset database (`SUPABASE_TEST_DISPOSABLE_DB=1`) |

## 2. Completed features (verified)

- **Auth and roles**: sign-in, refresh, sign-out, redirect to the right dashboard, protected pages, wrong-role redirects (browser and script).
- **Admissions & students**: database-generated IDs (BRI-2026-0038 in this run), duplicate email (any capitalisation) refused, only admins admit, students cannot change their ID or role, anonymous users read nothing.
- **Enrollment**: duplicate enrollment, same-batch transfer, full batch (TEST-B1 1/1) and cancelled batch (TEST-B9) all refused.
- **Attendance**: GPS check-in 0 and 14 min → Present, 15 and 30 → Late, 31 → Absent; duplicate check-in, outside radius (5.3 km), poor accuracy (500 m) and another batch's class refused; correction request → trainer cannot approve, admin can → history kept; other trainers cannot see it.
- **Fees**: receipt numbers, partial status, overpayment refused, payments cannot be edited, trainers cannot see fees, waiver needs a reason, full waiver → Waived.
- **Assignments / projects / assessments / points**: see the points section below; plus team projects, approvals, regrading.
- **Certificates**: 8-rule eligibility (Aarav 8/8, Distinction), approval refused for ineligible students and for trainers, students see only their own eligibility, PDF download only for admin and the certificate's own student, public QR page shows only name, course, number, date, grade and status; number lookup needs the holder's name and cannot be called from the browser.
- **Internships & placements**: weekly reports and mentor review, final evaluation required before completion approval, progress history, statuses incl. Interviewed / Placed, offer status, mock interviews, staff notes hidden from students and trainers.
- **Points**: dashboard card, history pages, admin rules page, trainer awards (pages verified for each role).

## 3. Bugs fixed during the project

Found and fixed (all with tests or live checks at the time):
1. Inviting an admitted student always failed (security trigger blocked linking the account).
2. Uploads over 1 MB crashed the page (server request limits).
3. Payments plus waivers could exceed the fee.
4. Withdrawal had no reason; restoring an archived student left them Inactive.
5. Past-due assignments showed "Absent"; assignments could be tagged with another course's module.
6. Admin-created sessions/assessments had no trainer.
7. Project resubmission without a new file dropped the earlier file.
8. Database permission checks re-ran for every row (up to 10× slower lists).
9. Certificate number lookup let anyone list holders' names → now needs number **and** name, rate limited.
10. Certificate PDF: overlapping footer text; no logo; no issue date; long names could overflow.
11. Saving point rules with one bad value saved the others anyway.
12. Wrong-role pages redirected only in the browser (after streaming) → now a proper 307.
13. Deleting a source record (assessment, assignment, project, class) left its points.

**This audit found no new application bugs.**

## 4. Points system: how it works and what is missing

| Event | Points | When it is applied |
| --- | --- | --- |
| On-time attendance / Late / Unexcused absence | +2 / −2 / −5 | When the class is **finalised**: marked Completed by staff, or by the daily job for classes that ended more than 24 h ago. Corrections and approved leave re-score it; excused = 0. |
| Every 3rd late arrival in a batch | −3 extra | With the 3rd, 6th, 9th… late; removed if a late is corrected |
| Assignment submitted on time / late but accepted | +5 / +2 | On first submission, judged against the **current** deadline (extensions fix it) |
| Assignment not submitted by the final deadline | −3 once | By the daily job after deadline + grace; reversed if it is submitted later |
| Assignment approved | +3 | On approval; reversed if the approval is withdrawn |
| Mini-project approved | +10 | On mentor approval only |
| Assessment passed | +5 | When a passing result is saved; reversed if regraded below the pass mark or the assessment is cancelled |
| Behaviour / contribution | +1 to +3 | Trainer award with a reason; deductions are trainer **requests** approved by an admin |

Safety: one active ledger row per event (database constraint), no edits or deletes (reversal rows only), every row stores the rule version, balance cannot go below 0 unless switched on, manual changes need a reason and are audit-logged. Points count from 27 Nov 2026 (no back-dating).

The one script "failure" (46/47): the script expected only 2 students in TEST-B2, but this audit had just admitted a third TEST student there, who was correctly given an absence. No duplication happened.

Added on 29 Nov: **Capstone approved +15** (on mentor approval only, once) and **Final assessment passed +10** (replaces the +5 rule for finals). Both are editable on **Points & rules** like the others.

**Fixed on 29 Nov:** the jobs run automatically (hourly / daily via `pg_cron`), students are notified of every change, points are in the CSV exports, capstone and final assessment have their own rules.

**Still true (by design; say if you want it changed):**
1. "Assessment finalised" means "result saved", not "assessment marked Completed".
2. With negative balances off, deductions are capped at 0, so the order of events can change the final balance slightly. The student is told when a deduction was capped.
3. Points are not on the admin dashboard (they are on each student's profile, the student dashboard, the Points page and the CSV export).

## 5. Test and demo data

See [TEST_DATA.md](./TEST_DATA.md). Current counts (`node scripts/test-data/test-data.mjs`): 16 TEST/test-created students, 16 test logins, 1 course, 3 batches, 78 assignments, 174 class sessions, 6 assessments, 4 projects, 16 enquiries, 2 internships, 2 placements, 2 mock interviews, 182 points rows (28 of them on demo students), 291 notifications. Demo seed data (Aarav, Diya, … FSWD-2026-A …) is separate and kept.

Production stays clean because the hosted project only gets the migrations (`supabase db push`, no seed), and the test scripts and integration tests only ever talk to the local Docker database.

Touched demo records (only a database reset restores them): Sara Khan's fee (4 voided test payments, a test waiver); Aarav and Diya's test points; one `TEST-audit-3mb.pdf` uploaded to Aarav's documents during this audit.

## 6. Remaining issues before going live

1. **No email provider** yet: invites and password resets need SMTP in production (PRODUCTION_SUPABASE.md). Points changes, reminders and alerts are **in-app only**; email copies would need an email service and are not built.
2. **Two-step sign-in is optional**, not forced: each admin must set it up on the Account page. Forcing it for every admin (blocking admin pages until it is set up) is a small follow-up if you want it. Keep at least two admins so one can reset the other's lost phone.
3. Not tested: GPS check-in on a real phone, printing the certificate on paper, anything on a hosted Supabase project or on Vercel (including uploads over 4.5 MB on Vercel itself and the cron jobs on the hosted database).
4. Online classes still use GPS check-in (trainers mark online students by hand).
5. Turn on **leaked-password protection** in the hosted Supabase project (Authentication → Passwords; a paid-plan feature).
6. Someone repeatedly failing a certificate-number lookup can block name-based checks of that number for an hour (the QR link still works).
7. Test-data cleanup is waiting for your decision. New TEST records from this round: "TEST Upload Admission" student, "TEST Direct upload brief" assignment, TEST capstone project and TEST final assessment in TEST-B2, TEST documents on TEST Student One.

## 7. Manual testing checklist

Follow [MANUAL_TESTING.md](./MANUAL_TESTING.md). In short, at http://localhost:3000 with the seed logins (password `Briwon@2026`):
- [ ] Sign in, refresh, sign out, Back button after sign-out, wrong password, as each role
- [ ] Admin: open every menu item; admit a TEST student; record a payment; approve/revoke flow on Certificates; Points & rules
- [ ] Trainer (trainer@): only FSWD/DA/TEST batches; Meera's profile → 404; mark attendance; review a submission; award a bonus
- [ ] Trainer (trainer2@): only UI/UX students
- [ ] Student (student@): only own data; certificate PDF; My points; check-in screen on a phone (on the HTTPS preview)
- [ ] Public /verify: number + correct name → valid; wrong name → not found

**New in this round**

Large uploads (repeat on the Vercel preview, where the 4.5 MB limit applies):
- [ ] Student → Documents: upload a 6–9 MB PDF. The button shows "Uploading…", then the document appears and opens.
- [ ] Trainer → Assignments → new assignment with a 5+ MB brief; Student → that assignment → submit a 5+ MB file; trainer downloads it.
- [ ] Admin → Students → Admit with a 5+ MB document attached.
- [ ] An 11 MB file and a `.exe` are refused with a clear message.

Points and notifications:
- [ ] Trainer → a TEST student → **Bonus** +2 with a reason. Sign in as that student: the bell shows "+2 points" with the reason; **My points** lists it with date, reason and who gave it.
- [ ] Admin → reverse that row with a reason → the student gets "Points corrected: -2".
- [ ] Approve a TEST capstone → +15 once (approve again: no second +15). Save a passing result on a TEST final assessment → +10.
- [ ] Admin → Reports → **Points ledger** CSV opens with reason, rule version and who.

Scheduled jobs:
- [ ] In the SQL editor (local Studio: http://127.0.0.1:54323): `select jobname, schedule, active from cron.job;` shows `briwon-points-hourly` and `briwon-daily-alerts`, both active.
- [ ] After the next hour: `select status, start_time from cron.job_run_details order by start_time desc limit 5;` shows *succeeded*.

Security:
- [ ] Browser dev tools → Network → any page → response header `Content-Security-Policy` is present; Console shows no CSP errors while using the dashboard, uploads and certificates.
- [ ] Admin dashboard shows the two-step reminder → **Account → Set up two-step sign-in** → scan the QR with Google or Microsoft Authenticator → enter the code → "On".
- [ ] Sign out, sign in: after the password you land on **Enter your sign-in code**; a wrong code is refused; the right code opens the dashboard. Opening `/admin` directly before entering the code sends you back to the code page.
- [ ] As a second admin: **Settings → Reset two-step sign-in** for the first admin with a reason → they can sign in with the password only; **Audit log** shows `mfa_reset`.
- [ ] Turn it off again on Account if you don't want it on the local admin.

## 8. Exact next steps

**GitHub**
1. In your terminal, in the project folder: `git push -u origin claude/project-thread-3nzqxh`. The branch is new on GitHub, so nothing is overwritten.
2. Open a pull request into `main` on GitHub but **don't merge yet**: merging to `main` will become the production deployment.

**Before production**
3. Decide on the test-data cleanup (local only).
4. Choose an email provider (for example Resend or your domain's SMTP) for invites and password resets.

**Vercel preview** ([DEPLOYMENT.md](./DEPLOYMENT.md))
5. Create the `briwon-staging` Supabase project, `npx supabase link` → `db push --dry-run` → `db push` (this also schedules the cron jobs), first admin, auth URLs, templates, check TOTP is enabled.
6. Import the repo in Vercel, production branch `main`, Node 22, Mumbai region; add the 4 variables for **Preview** with staging values; deploy the branch; run the preview checklist including the **large-upload** and **two-step sign-in** checks above.

**Production** (only after you confirm the preview, [PRODUCTION_SUPABASE.md](./PRODUCTION_SUPABASE.md))
7. Create `briwon-production`, apply migrations (no seed), auth URLs for your domain, SMTP, first admin (then set up two-step sign-in), check the cron jobs exist.
8. Add the 4 variables for **Production**, add the domain, merge the pull request into `main`, then verify Settings shows the production database.
