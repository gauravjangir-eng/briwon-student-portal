# Project notes

Reference for whoever maintains the Briwon Academy Student Portal. For setup see [README.md](./README.md); for what is built and tested see [BUILD_PROGRESS.md](./BUILD_PROGRESS.md).

## Architecture

- **Next.js App Router** (server components by default). Pages read data on the server with the signed-in user's Supabase session, so every query is filtered by Row Level Security.
- **Writes** go through server actions in `src/lib/actions/` (validated with zod) or directly through Postgres functions (RPCs). Rules that must never be bypassed live in the database:
  - attendance check-in and marking: `student_check_in`, `staff_mark_attendance`, `review_attendance_correction`
  - assignments and projects: `submit_assignment`, `review_submission`, `submit_project`, `review_project`
  - assessments: `record_assessment_result`
  - certificates: `certificate_eligibility`, `approve_certificate`, `revoke_certificate`, `verify_certificate`
  - admissions: `admit_student`, `enroll_student`, `transfer_student`
  - triggers for ID numbers, fee status, payment immutability, approved leave, history tables, notifications and the audit log
- **Roles** are stored on `profiles.role` (admin / trainer / student). A trigger stops anyone except an admin from changing a role. New sign-ins are linked to their student or trainer record by email.
- **Files** live in three private Storage buckets. The first folder of every path is the owner (student id or batch id), and storage policies check it. The app hands out signed URLs that expire after a short time from `/api/files`, only after checking the user may see that file.
- **Time zone**: the academy runs on India time (Asia/Kolkata, UTC+05:30). The database stores UTC; the app shows and accepts IST.

## User management (Admin → User management)

- One page (`/admin/users`) with **Students** and **Mentors** tabs. "Mentor" in the UI is the `trainer` role in the database.
- **Account status:** Not invited (record only) → Invited (account exists, link not opened) → Active. Inactive = admin switched access off (`profiles.is_active = false`); records are kept. Invitation details come from `admin_account_status()`, an admin-only, read-only function over `auth.users`.
- **IDs:** Student `BRI-2026-0001`, Mentor `BRI-M-2026-0001`, both from the `id_counters` table inside the database, so they never repeat. Older mentors keep their `BRI-TRN-…` codes.
- **Share access:** copies the login URL, ID and email. People who have not accepted get *Resend invitation* and a one-time *setup link* (for WhatsApp/SMS); people who have accepted get *Email a password reset link*. Passwords are never shown or stored by the portal.
- Mentors see only the batches they are assigned to (`batch_trainers`); the course comes from the batch.
- An admin cannot deactivate or change the role of their own account (database guard). Admin accounts cannot be created from the portal.
- Invites, reset emails and setup links are logged (`invite`, `password_reset_sent`, `setup_link`) and limited to 30 per admin per hour.

## Attendance only on the academy WiFi (Admin → Settings → Attendance WiFi)

- A browser cannot read the WiFi name, so the check uses the **public IP address** the check-in request comes from. Everyone on the academy router shares that address (IPv4), or one IPv6 `/64` range.
- `academy_networks` (admin only) lists the allowed addresses/ranges, with provider Airtel / Jio / Other and an on/off switch. `academy_settings.checkin_network_mode` is `off` (GPS only, the old behaviour), `wifi` (network only, no location asked) or `wifi_and_gps`.
- The portal server reads the IP from Vercel's `x-real-ip` / `x-forwarded-for` (set by Vercel, not the browser) and calls `student_check_in_verified`, which only the service role can execute, so a student cannot claim a fake IP. The old `student_check_in` RPC refuses while WiFi is required. Needs `SUPABASE_SERVICE_ROLE_KEY`.
- The IP is stored on `check_in_attempts.client_ip` and `attendance.client_ip`. The page shows blocked check-ins of the last 7 days by IP, which is how you notice that the academy's address changed.
- Home broadband IPs from Airtel and Jio are usually **dynamic** (they can change after a router restart). Ask the provider for a static IP, or re-add the address with "Add this WiFi" when it changes.

## Logins, usernames and one-device sign-in

- **Usernames:** every account gets one automatically (`rahul.sharma`, then `rahul.sharma2` …) from a database trigger. The login page accepts email, username or Student / Mentor ID; usernames and IDs are turned into the email on the server with the service role, so the page never reveals anyone's email. Only an admin can change a username.
- **Logins work at once from every panel path.** Admission form, Invite student / Invite mentor, and Briwon AI's "admit student" card default to **Create username & password now**: a confirmed Supabase Auth account with a random temporary password (`createLoginNow` in `src/lib/invites.ts`), shown to the admin once with a WhatsApp message. Bulk add does the same. The activation-email option is still there; with it the person can sign in only after opening the link.
- **Login & access → Set username & password yourself:** the admin types the username (unique, 3–32 small letters/numbers/dot/underscore) and password (8+ with a letter and a number). Works for a new login, an unopened invitation or an account in use (its old password stops working). Students and mentors only, never admins; deactivated accounts must be activated first. Optional "choose a new password at first sign-in". Checked on the server (`setLoginManually`), logged as `credentials_generated` with `chosen_by_admin`.
- **Login & access → Create username & password now:** for anyone who has never signed in (no account yet, or an invitation that was never opened). An invited account gets the password and is confirmed, so it no longer waits for the email. Never offered for accounts already in use (those get a reset link). The password is never stored or logged; the person must choose their own at first sign-in (`profiles.must_change_password`). Counts toward the 30-per-hour link limit (`credentials_generated`).
- **One device per account** (students and mentors; admins are exempt; switch in Settings): the browser keeps a random `briwon_device` cookie and the database stores only its SHA-256 hash (`account_devices`). The first device that signs in is bound. A sign-in from another device is refused and filed in `device_requests`; admins are notified and decide under User management → Device requests. Approving moves the account and the old device is signed out on its next page load (checked server-side in `getCurrentUser` via `claim_device`, not in the middleware). "Reset device" lets the next device bind. Clearing browser data or using a private window counts as a new device.

## Business rules and defaults

Every value below is editable by an admin in **Settings**, and each change is kept in the settings history.

| Rule | Default |
| --- | --- |
| Check-in opens before class | 15 min |
| Present / late / absent | 0–14 min / 15–30 min / after 30 min |
| Campus radius / max GPS accuracy | 150 m / 100 m (seed uses 200 m for the demo campus) |
| A late mark counts toward attendance as | 1.0 of a present mark |
| Late submission grace | 7 days, counted as on time when the assignment uses the "grace" policy |
| Grade weights | Assignments 30, projects 30, final assessment 40 |
| Grades | Distinction ≥ 85, Merit 70–84, Pass 50–69 |

**Certificate eligibility (all 8 must be met):**
1. Attendance at least 75%.
2. At least 80% of required assignments on time.
3. Each required assignment scores at least 50%.
4. All 4 mini-projects submitted.
5. Capstone submitted and presented.
6. Capstone score at least 50/100.
7. Final assessment at least 60%.
8. Fees cleared or officially waived.

Meeting all eight only makes a student *eligible*. An admin still approves each certificate.

Decisions I made without an answer from Parth (all changeable in Settings): the 7-day grace rule, the 30/30/40 weights, late = 1.0, the 15-minute check-in window, and payments recorded manually by an admin (there is no online payment gateway).

## Security review (Stage 13)

Checked and in place:
- RLS is enabled on every table in `public`. Anonymous users have no table access. The only thing they can call is `verify_certificate`, which returns name, course, grade, dates and status only.
- The service role key is used only in `src/lib/supabase/admin.ts`, which imports `server-only`, so it cannot end up in browser code. It is used only to send invitations.
- No secrets are in the repository: `.env*` is ignored except `.env.example`, which holds placeholders. Git history was checked for keys.
- Admins can never see passwords. Accounts are created by invitation, and users set their own password through Supabase Auth.
- No card numbers, CVV or bank credentials are stored. Payments record amount, date, method and reference only.
- Students cannot change their role, Student ID, batch, marks, attendance or fee records. Trainers cannot overwrite attendance, read fees, or see placement notes. These were tested against the database directly, not just the UI.
- Payment records are append-only (void with a reason instead of delete). Attendance and submission changes keep history. Sensitive tables write to the audit log.
- Uploads are limited to 10 MB and to a list of allowed file types, checked both in the app and in the bucket settings. File names are cleaned.
- CSV exports neutralise spreadsheet formulas (`=`, `+`, `-`, `@`).
- The login redirect only allows paths on this site (no open redirect).
- Security headers are set in `next.config.ts`: no framing, nosniff, a strict referrer policy, HSTS, and geolocation allowed only for this site. The `X-Powered-By` header is off.
- `npm audit` shows 0 vulnerabilities in production dependencies. Next's bundled `postcss` is pinned to a fixed version through `overrides`.
- Signup is disabled; only admins add people.

Recommended before real use:
- Turn on **leaked password protection** and set a password policy in the hosted Supabase Auth settings.
- Add a strict Content-Security-Policy once the final domain and any analytics are known.
- Add **rate limiting** on login and password reset. Supabase applies its own limits; consider Vercel's firewall too.
- Ask admins to use multi-factor authentication. Supabase supports it, but the portal does not ask for it yet.

## Admin access and roles

- The dashboard is chosen on the server from `profiles.role` after Supabase Auth checks the session (`homeFor` in `src/lib/auth.ts`). Nothing the browser sends (form fields, URL, user metadata) can change it. Every `/admin` page is guarded by `requireRole("admin")` in the layout and the page, and RLS checks it again in the database.
- A role can only be changed by an admin or by someone with database access, and an admin cannot change their own role.
- **Making someone an admin** (the person must already have signed in once, so their profile exists). Check first, read-only:
  ```sql
  select p.email, p.role, p.is_active, u.email_confirmed_at, u.last_sign_in_at
    from public.profiles p join auth.users u on u.id = p.id
   where p.email = lower('<their email>');
  ```
  Then, in the Supabase SQL editor: `update public.profiles set role = 'admin' where email = lower('<their email>');` They sign out and back in to reach `/admin`.

## Environment variables

| Name | Where | Secret? | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel + `.env.local` | No | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel + `.env.local` | No (public, protected by RLS) | Anon or publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (server only) + `.env.local` | **Yes** | Sending invitations. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SITE_URL` | Vercel + `.env.local` | No | Public URL used in emails and certificate QR codes, e.g. `https://portal.briwonacademy.com` |

Put real values in Vercel's Environment Variables screen and in your local `.env.local`. Never put them in code or commit them.

## Points section (Admin → Points)

- Points has its own highlighted group at the top of the admin menu: **Points Overview** (`/admin/points`: totals, top students, low balances, deduction requests, recent transactions, reminders), **Student Points** (`/academics/points`) and **Points Rules** (`/admin/points/rules`). The Points Overview entry shows a badge with the number of pending deduction requests.
- **Reminders:** "Send points reminder" notifies every active student with a portal account of their balance (`points_send_reminders()`, admin only, at most once per 10 minutes, logged as `points_reminder` in the audit log). The same reminder goes out automatically every Monday at 09:00 IST (pg_cron job `briwon-points-weekly`).
- Courses no longer carry a fee in the portal. The fee is entered per student at admission or enrollment. The `courses.fee_amount` column is kept (default 0) so nothing in the database changes.
- Enquiries were removed from the portal. The `leads` table and its data are left in the database untouched.

## Speed notes

- The middleware and `getCurrentUser()` check the session with `supabase.auth.getClaims()`, which verifies the JWT locally with Supabase's cached public keys instead of calling Supabase Auth on every request and link prefetch. On projects still using the legacy JWT secret it falls back to the server check. A signed-out or revoked session stops working when its access token expires (1 hour by default); deactivated users are blocked at once by the `profiles.is_active` check.
- The profile, student and trainer rows are read in one query.
- Pages visited in the last 30 seconds are reused when moving back and forth (`staleTimes.dynamic`); every save refreshes the page, which clears that cache.
- The Briwon AI panel's code loads after the page, not with it.

## Database migrations

Migrations are in `supabase/migrations/` and run in order. They have not been applied to any hosted project yet.

```bash
npx supabase login                       # opens the browser
npx supabase link --project-ref <ref>    # your project's reference id
npx supabase db push                     # applies the migrations
```

Do **not** run `supabase/seed.sql` on production: it creates demo accounts with a known password. After pushing, create the first admin:
1. In Supabase, go to Authentication, then Users, and invite the admin's email.
2. In the SQL editor, run `update public.profiles set role = 'admin' where email = '<their email>';`
3. Then, in the portal's Settings, set the campus location and radius.

Regenerate types after a schema change with `npm run db:types`.

## Going live (needs Parth's approval: creates accounts, may cost money)

1. **Supabase project.** Create one in the Mumbai (ap-south-1) region. The free tier is fine to start; it pauses after a week of no use, so a paid plan is likely for real use. Then:
   - Push the migrations.
   - Under Auth, then URL configuration, set the Site URL to the portal URL and add `https://<portal-domain>/auth/confirm**` as a redirect URL.
   - Under Auth, then Email Templates, paste `supabase/templates/invite.html` and `recovery.html`. They link to `/auth/confirm` with `token_hash`, which the app needs.
   - Keep signups disabled.
2. **Email provider.** Supabase's built-in email has a very low hourly limit and is meant for testing only. Configure custom SMTP (for example Resend, Postmark, Amazon SES or Brevo) under Auth, then SMTP settings, and send a test invite. Until then, do not tell students they will receive emails.
3. **Vercel.** Import the GitHub repo with the Next.js preset, add the 4 environment variables, and deploy a preview first.
4. **Domain.** Add `portal.briwonacademy.com` in Vercel, then create the CNAME record it shows at your DNS provider. Update `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL to match. Certificate QR codes use this URL, so set it before issuing real certificates.
5. **Daily alerts.** Run them from the admin dashboard button for now. To automate, schedule `select public.run_daily_alerts();` with Supabase `pg_cron`.
6. **Backups.** Daily backups come with Supabase paid plans. Export important reports regularly.

## Known limits and open items

- Notifications are **in-app only**. Email notifications for assignments, fees and similar would need the SMTP provider above, plus a small sending job.
- There is no online payment gateway; admins record payments by hand.
- GPS check-in depends on the phone's location accuracy and the browser permission. Students who cannot check in can ask their trainer to mark them or file a correction.
- The Playwright browser check used in development is not committed. Adding an end-to-end suite to CI is a good next step.
- No CI workflow is set up yet. A GitHub Action running lint, typecheck, unit tests and the build would be cheap to add.

## Join link, approvals and low points

- **One link to share:** `<site>/join` (students), `/join?as=mentor`, `/join?as=admin`. Admin → Users & Access → **Join requests** shows the links with Copy / WhatsApp buttons. Links are built from `NEXT_PUBLIC_SITE_URL` (set it to the custom domain in Vercel), never a preview `vercel.app` address.
- The public form saves to `access_requests` (service role only, honeypot, 5 per IP per hour, 60 per hour overall; one pending request per email). Admins get a notification, a red line on the dashboard and a badge in the menu.
- **Approve:** the admin chooses Student (with batch), Mentor or Admin (needs a confirmation tick), an optional username and the password (generated, editable). The record and a working login are created at once; the WhatsApp/email message is shown once. Only for emails with no account or record yet. **Reject** creates nothing.
- **Points bar:** the student dashboard shows course progress (classes held / scheduled) and points against `academy_settings.points_goal`, with a "points low, work more" hint below `low_points_threshold` (both in Settings → Points alerts).
- **Low points alert:** `low_points_students()` (admin only) lists active students admitted 7+ days ago below the mark; the admin dashboard shows them, and `briwon-low-points-daily` (10:00 IST) notifies every admin once a day.
- **Briwon AI punch:** "aaj ki punch kar do" punches in only when the request comes from an active academy network (Airtel/Jio, Settings → Attendance WiFi), whatever the check-in mode. In WiFi-only mode it punches at once; in GPS modes it shows the PUNCH IN card and the server checks the WiFi again.
