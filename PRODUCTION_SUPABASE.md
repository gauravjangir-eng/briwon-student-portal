# Production Supabase environment

A **separate** hosted Supabase project for real academy data. Development keeps using the local Docker database; previews use a staging project (see [DEPLOYMENT.md](./DEPLOYMENT.md)). Production never shares a database, keys or test data with either.

## What the app expects (names only)

| Variable | Where it is set | Secret? | Used by |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel → Production | No | Browser and server: every database call |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel → Production | No (the **publishable** key; RLS protects data) | Browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel → Production, **Sensitive** | **Yes** (the **secret** key) | Server only: sending invitations and the rate-limited public certificate lookup |
| `NEXT_PUBLIC_SITE_URL` | Vercel → Production | No | Links in emails and certificate QR codes |

How the secret stays on the server (checked in the code):
- It is read in one file, `src/lib/supabase/admin.ts`, which starts with `import "server-only"`. If any browser component ever imported it, the build would fail.
- It is only used from server actions (`src/lib/actions/admin.ts`, `src/lib/actions/verify.ts`) after the caller is checked.
- It has no `NEXT_PUBLIC_` prefix, so Next.js never puts it in browser code. The production build's browser files contain the variable's name (in a help message) but never a value.

## Step 1. Create the production project

1. https://supabase.com/dashboard → **New project**.
2. Name `briwon-production`, region **South Asia (Mumbai)**, a strong database password saved in your password manager (not in the repo, not in chat).
3. Plan: the free plan pauses after a week without use and has no backups. For real student data use **Pro**, which includes daily backups.
4. Never put development or staging keys into the production Vercel environment, and never reuse the local `Briwon@2026` accounts.

## Step 2. Apply the migrations safely

From the project folder on your laptop:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <production project ref>
```

You will be asked for the production database password. Check which migrations are pending and what would run, without changing anything:

```bash
npx supabase migration list
```

```bash
npx supabase db push --dry-run
```

Then apply them:

```bash
npx supabase db push
```

- `db push` runs only the files in `supabase/migrations/` (23 today), in order, and records them. It **does not** load `supabase/seed.sql` (demo accounts with a known password), so do not add `--include-seed`.
- Never run `supabase db reset --linked`, `supabase/seed.sql`, the integration tests or `scripts/test-data` against production.
- Later updates: commit new migration files, run `--dry-run`, take a backup (Dashboard → Database → Backups, or `npx supabase db dump -f backup.sql`), then `db push`.
- When you are done, link back to staging (`npx supabase link --project-ref <staging ref>`) so you don't push to production by accident. Linking never touches your local Docker database.

## Step 3. Authentication settings (Dashboard → Authentication)

- **URL Configuration**
  - **Site URL:** `https://portal.briwonacademy.com` (your final domain)
  - **Redirect URLs:** `https://portal.briwonacademy.com/auth/confirm**` only. Do **not** add `*.vercel.app` or `localhost` here; those belong to staging and development.
- **Sign In / Providers → Email:** "Allow new users to sign up" **off** (only admins add people). Confirm email **on**.
- **Email Templates:** paste `supabase/templates/invite.html` into *Invite user* and `supabase/templates/recovery.html` into *Reset password*. They link to `/auth/confirm` with a `token_hash`, which the app requires.
- **SMTP Settings:** set up a real sender (Resend, Postmark, Amazon SES or Brevo) with an address on your domain. The built-in sender is limited to a few emails an hour and is not for production.
- **Attack Protection / Passwords:** minimum length 8 or more with letters and digits; turn on leaked-password protection (Pro); keep the default rate limits.
- **Multi-factor:** check TOTP (App Authenticator) is enabled; see *Two-step sign-in* below.

Create the first admin:
1. **Authentication → Users → Invite user** → the admin's real email.
2. **SQL Editor:**
   ```sql
   update public.profiles set role = 'admin' where email = '<admin email>';
   ```
3. The admin opens the invite email, sets a password, signs in, and fills in **Settings** (academy name, campus location and radius).

## Step 4. Vercel production variables

Vercel → Project → **Settings → Environment Variables**. For each, tick **Production** only:

| Name | Value comes from (production project) |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → Data API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API Keys → **Publishable** key (`sb_publishable_…`), or the legacy *anon* key |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API Keys → **Secret** key (`sb_secret_…`), or the legacy *service_role* key. Switch on **Sensitive**. |
| `NEXT_PUBLIC_SITE_URL` | `https://portal.briwonacademy.com` |

Copy each value straight from Supabase into Vercel. Don't paste them into chat, email, tickets or commits. The `NEXT_PUBLIC_` values are built into the app, so redeploy after changing them.

If a secret key is ever exposed: Supabase → API Keys → create a new secret key, update Vercel, redeploy, then delete the old key.

## Step 5. Storage buckets and policies

You don't create these by hand: the migrations do (`20261127000400_storage.sql`, `20261127001000_team_project_files.sql`). Check under **Storage**:

| Bucket | Public | Size limit | Holds |
| --- | --- | --- | --- |
| `student-files` | **No** | 10 MB | documents, submissions, project files, internship reports, resumes (folder = student id) |
| `course-files` | **No** | 10 MB | assignment attachments (folder = batch id) |
| `admin-files` | **No** | 10 MB | fee waiver documents (admins only) |

All three must show **Private**. Files are only reachable through short-lived signed links that the app hands out after checking who is asking. Uploads go straight from the browser to these buckets, so Vercel's 4.5 MB request limit does not apply.

SQL check (SQL Editor):
```sql
select id, public, file_size_limit from storage.buckets order by id;
select count(*) as storage_policies from pg_policies where schemaname = 'storage';
```
Expected: 3 buckets, all `public = false`, `file_size_limit = 10485760`; **8** storage policies.

## Step 6. Verify Row Level Security

**Structure (SQL Editor):**
```sql
-- Every table in the public schema must have RLS on: expect 0 rows
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;

-- Policy count: expect 101 (as of migration 20261128000100)
select count(*) from pg_policies where schemaname = 'public';
```

**Anonymous access (from your laptop):** the publishable key alone must not read any private data. Replace the two placeholders; the publishable key is not secret, but don't paste the secret key here.
```bash
curl -s "https://<project-ref>.supabase.co/rest/v1/students?select=id" -H "apikey: <publishable key>"
```
Expected: `[]`. Try `fees`, `attendance`, `submissions` too; all return `[]`.

**Behaviour by role:** run the full role checks on the **staging** project (same migrations, so the same rules) rather than putting test people into production:
- Admin sees everything; Trainer only their batches and students; Student only their own records; wrong-role pages redirect. Follow [MANUAL_TESTING.md](./MANUAL_TESTING.md) on the staging preview.
- In production, check with the first real accounts once they exist: the admin sees the admin dashboard; the first trainer sees only their batch; the first student sees only their own profile, attendance, fees and points.

## Step 7. Confirm the live app uses the production database

1. **Settings page:** sign in as the production admin → **Settings**. The top line shows *Connected database: `<production-ref>.supabase.co` (hosted)*. It must match the production project's URL, not staging's, and must not say *local development*.
2. **Only production accounts work:** `admin@example.com` / `Briwon@2026` must **fail** to sign in on the live site (those exist only locally).
3. **Browser check:** on the live site press F12 → Network, reload: requests go to `https://<production-ref>.supabase.co`.
4. **Round trip:** create one clearly named record (for example an announcement "Setup check", then delete it) and see it appear in Supabase → Table Editor of the **production** project.
5. **Vercel:** the Production deployment's environment variables list the production URL; Preview lists the staging URL.

## Scheduled jobs (automatic)

The migration `20261128000400_schedule_daily_jobs.sql` enables `pg_cron` and schedules two jobs inside the database, so nobody has to press a button and no outside service is needed:

| Job | When | What |
| --- | --- | --- |
| `briwon-points-hourly` | Every hour at :05 | Finalises classes that ended over 24 h ago (attendance points) and applies missed-assignment penalties |
| `briwon-daily-alerts` | 01:30 UTC = 07:00 IST | Attendance warnings, deadline reminders, low-performance alerts |

Both are safe to run any number of times (each event can only be scored once). After `db push`, check them in **Integrations → Cron** (or `select jobname, schedule, active from cron.job;` in the SQL editor) and look at the run history the next day. The **Run daily alerts** button on the admin dashboard still works for an immediate run.

## Two-step sign-in (MFA)

Authenticator-app sign-in (TOTP) is on by default in hosted Supabase projects; check **Authentication → Multi-Factor** shows *TOTP: enabled*. Then each admin opens **Account** in the portal and sets it up (the admin dashboard shows a reminder until they do). A user who loses their phone can be reset by another admin under **Settings → Reset two-step sign-in**. Keep at least two admin accounts so this is always possible.
