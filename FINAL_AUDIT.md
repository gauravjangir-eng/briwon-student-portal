# Final pre-deployment audit

Run on 28 Nov 2026 against branch `claude/project-thread-3nzqxh` (local commit `72c334d` plus this report), local Supabase in Docker. Everything marked **Verified** was checked in this audit run, by script or in the browser. Nothing was reset, deleted, pushed or deployed.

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

**Missing or incomplete:**
1. **The daily job is manual.** Unless staff mark classes Completed, attendance points and missed-assignment penalties only appear after an admin presses *Run daily alerts*. Schedule it with `pg_cron` in production (SQL in PRODUCTION_SUPABASE.md).
2. Students are **not notified** when points change (they see it on their dashboard).
3. Points are **not in the CSV exports, reports or admin dashboard**.
4. No specific rules for the **capstone** or the **final assessment** (they use the general assessment rule; capstone has none).
5. "Assessment finalised" means "result saved", not "assessment marked Completed".
6. With negative balances off, deductions are capped at 0, so the order of events can change the final balance slightly.

## 5. Test and demo data

See [TEST_DATA.md](./TEST_DATA.md). Current counts (`node scripts/test-data/test-data.mjs`): 16 TEST/test-created students, 16 test logins, 1 course, 3 batches, 78 assignments, 174 class sessions, 6 assessments, 4 projects, 16 enquiries, 2 internships, 2 placements, 2 mock interviews, 182 points rows (28 of them on demo students), 291 notifications. Demo seed data (Aarav, Diya, … FSWD-2026-A …) is separate and kept.

Production stays clean because the hosted project only gets the migrations (`supabase db push`, no seed), and the test scripts and integration tests only ever talk to the local Docker database.

Touched demo records (only a database reset restores them): Sara Khan's fee (4 voided test payments, a test waiver); Aarav and Diya's test points; one `TEST-audit-3mb.pdf` uploaded to Aarav's documents during this audit.

## 6. Remaining issues before going live

1. **Uploads above 4.5 MB will fail on Vercel** (request size limit); the portal allows 10 MB. Fix before production: upload directly from the browser to Supabase Storage (recommended) or lower the limit to 4 MB.
2. **No email provider** yet: invites and password resets need SMTP in production; reminders are in-app only (no email reminders).
3. **Daily jobs are manual** (see §4).
4. Not tested: GPS check-in on a real phone, printing the certificate on paper, anything on a hosted Supabase project or on Vercel.
5. Online classes still use GPS check-in (trainers mark online students by hand).
6. Security hardening still open: Content-Security-Policy header, MFA for admins, Supabase leaked-password protection.
7. Someone repeatedly failing a certificate-number lookup can block name-based checks of that number for an hour (the QR link still works).
8. Test-data cleanup is waiting for your decision.

## 7. Manual testing checklist

Follow [MANUAL_TESTING.md](./MANUAL_TESTING.md). In short, at http://localhost:3000 with the seed logins (password `Briwon@2026`):
- [ ] Sign in, refresh, sign out, Back button after sign-out, wrong password, as each role
- [ ] Admin: open every menu item; admit a TEST student; record a payment; approve/revoke flow on Certificates; Points & rules
- [ ] Trainer (trainer@): only FSWD/DA/TEST batches; Meera's profile → 404; mark attendance; review a submission; award a bonus
- [ ] Trainer (trainer2@): only UI/UX students
- [ ] Student (student@): only own data; certificate PDF; My points; check-in screen on a phone (on the HTTPS preview)
- [ ] Public /verify: number + correct name → valid; wrong name → not found
- [ ] Upload a 2–4 MB document

## 8. Exact next steps

**GitHub**
1. In your terminal, in the project folder: `git push -u origin claude/project-thread-3nzqxh`. The branch is new on GitHub, so nothing is overwritten.
2. Open a pull request into `main` on GitHub but **don't merge yet**: merging to `main` will become the production deployment.

**Before production**
3. Ask Claude to make the direct-to-storage upload change (issue 1).
4. Decide on the test-data cleanup (local only).

**Vercel preview** ([DEPLOYMENT.md](./DEPLOYMENT.md))
5. Create the `briwon-staging` Supabase project, `npx supabase link` → `db push --dry-run` → `db push`, first admin, auth URLs, templates.
6. Import the repo in Vercel, production branch `main`, Node 22, Mumbai region; add the 4 variables for **Preview** with staging values; deploy the branch; run the preview checklist.

**Production** (only after you confirm the preview, [PRODUCTION_SUPABASE.md](./PRODUCTION_SUPABASE.md))
7. Create `briwon-production`, apply migrations (no seed), auth URLs for your domain, SMTP, first admin, pg_cron for the daily jobs.
8. Add the 4 variables for **Production**, add the domain, merge the pull request into `main`, then verify Settings shows the production database.
