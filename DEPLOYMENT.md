# Deploying to Vercel (preview first)

Checked on 28 Nov 2026 against branch `claude/project-thread-3nzqxh`.

## What the project needs

| Setting | Value |
| --- | --- |
| Framework | **Next.js 15.5** (App Router). Vercel detects it automatically. |
| Install command | default (`npm install`; Vercel uses the committed `package-lock.json`) |
| Build command | default (`next build`, same as `npm run build`) |
| Output directory | default (leave empty; Next.js manages `.next`) |
| Root directory | `./` (the repository root) |
| Node.js version | **22.x** (or 20.x). `package.json` requires Node 20.9 or newer. |
| Function region | **Mumbai (bom1)**, next to the Supabase project, for speed |
| `vercel.json` | not needed |

The production build was run on a clean copy of this branch: **it compiles and generates all 53 pages**, including with no secrets present (none are needed to build).

### Environment variables (names only)

| Name | Secret? | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | The hosted Supabase project URL. Built into the browser code, so set it **before** building. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No (protected by RLS) | The project's anon / publishable key. Also built in. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | Server only: invitations and the public certificate lookup. Mark it **Sensitive** in Vercel. Never give it a `NEXT_PUBLIC_` prefix. |
| `NEXT_PUBLIC_SITE_URL` | No | The site's public address, used in invite emails and certificate QR codes. Different for Preview and Production (see below). |

Never paste these values into chat, issues, commits or screenshots. Copy them straight from the Supabase dashboard into Vercel.

## Before you start: one thing to fix before production

**Uploads over 4.5 MB will fail on Vercel.** Vercel limits every request to a server function to 4.5 MB. The portal currently sends files through the server and allows up to 10 MB per file (and the admission form can carry four files at once). Locally this works; on Vercel, files between 4.5 MB and 10 MB will be rejected.
- For **preview testing**, use files under 4 MB.
- Before **production**, either lower the limit to 4 MB per file or switch uploads to go straight from the browser to Supabase Storage with signed upload links (recommended; keeps the 10 MB limit). Ask Claude to make this change.

## Step 1. Create hosted Supabase projects

The local Supabase in Docker cannot be used by Vercel. Create hosted projects at https://supabase.com/dashboard:
- **`briwon-staging`**: used by Preview deployments. Throwaway test data is fine here.
- **`briwon-production`**: used only by Production, created when you are ready to go live. Real academy data only.

Region: **South Asia (Mumbai)**. The free plan is enough for staging.

Apply the database schema (migrations only, **no demo or test data**). From the project folder:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <your staging project ref>
```

```bash
npx supabase db push
```

`db push` applies the 25 files in `supabase/migrations/` (tables, security rules, storage buckets). It does **not** load `supabase/seed.sql`. Never run `seed.sql`, the integration tests or `scripts/test-data` against a hosted project. Your local Docker database is not affected by linking.

Create the first admin:
1. Supabase dashboard → **Authentication → Users → Invite user** → your admin email.
2. **SQL Editor** → run (with your email):
   `update public.profiles set role = 'admin' where email = '<admin email>';`

Auth settings (dashboard → **Authentication**):
- **URL Configuration → Site URL:** the preview URL for staging (Step 4), later `https://portal.briwonacademy.com` for production.
- **Redirect URLs:** add `https://*.vercel.app/auth/confirm**` for staging, and `https://<your domain>/auth/confirm**` for production.
- **Email Templates:** paste `supabase/templates/invite.html` into *Invite user* and `supabase/templates/recovery.html` into *Reset password*.
- **Sign In / Providers:** keep "Allow new users to sign up" **off**.
- **Emails:** the built-in sender only sends a few emails per hour. That is enough for preview testing; production needs custom SMTP (Resend, Postmark, Amazon SES or Brevo).

## Step 2. Connect GitHub to Vercel

1. Make sure the branch is on GitHub: `git push -u origin claude/project-thread-3nzqxh`.
2. Go to https://vercel.com/new and sign in (with GitHub is simplest).
3. **Import Git Repository** → if the repo is not listed, click **Adjust GitHub App Permissions** and allow access to `gauravjangir-eng/briwon-student-portal` only.
4. Select **briwon-student-portal** → **Import**.

## Step 3. Configure the project

On the import screen:
- **Project Name:** `briwon-student-portal`
- **Framework Preset:** Next.js (auto-detected)
- **Root Directory:** `./`
- Build and Output Settings: leave defaults
- Environment Variables: leave empty for now (you add them per environment in Step 4)
- Click **Deploy**.

This first deployment builds `main`, which only contains the initial commit, so it will fail or deploy an empty page. That is expected and harmless: **nothing real goes to production**.

Then, in the project's **Settings**:
- **Git → Production Branch:** `main`. Every other branch (including `claude/project-thread-3nzqxh`) becomes a **Preview** deployment. Production only changes when something is merged into `main`.
- **Build & Deployment → Node.js Version:** 22.x
- **Functions → Function Region:** Mumbai, India (bom1)
- **Deployment Protection:** keep **Vercel Authentication** on for previews, so only you (signed in to Vercel) can open them.

## Step 4. Add environment variables (Preview only for now)

**Settings → Environment Variables.** For each variable, tick **Preview** only (not Production), paste the value from the **staging** Supabase project, and for the service role key switch on **Sensitive**:

- `NEXT_PUBLIC_SUPABASE_URL`: staging Project URL (Supabase → Project Settings → Data API)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: staging anon / publishable key (Project Settings → API Keys)
- `SUPABASE_SERVICE_ROLE_KEY`: staging service_role / secret key (**Sensitive**)
- `NEXT_PUBLIC_SITE_URL`: the branch preview address, for example
  `https://briwon-student-portal-git-claude-project-thread-3nzqxh-<your-team>.vercel.app`
  (copy the exact one from the deployment page after Step 5, then redeploy)

Production variables are added later, with values from the **production** Supabase project, when you are ready to go live.

## Step 5. Deploy the preview

Deployments tab → **Create Deployment** → branch `claude/project-thread-3nzqxh` (or push a new commit to that branch). Wait for **Ready**.

If you set `NEXT_PUBLIC_SITE_URL` after this build, click **⋯ → Redeploy** so the new value is built in, and put the same address in Supabase **Site URL**.

## Step 6. Test the preview (before any production deploy)

Open the preview URL and check, using **TEST**-labelled records only:
1. Sign in as the admin from Step 1. Refresh; sign out; open `/admin` signed out → sent to sign-in.
2. Settings: set the campus location and radius.
3. Create TEST Course, TEST batch, a trainer and a TEST student (`test.…@example.com` addresses cannot receive mail; for the invite test use an email you own).
4. Send the student an invite → the email arrives → link opens the **preview** site → set password → student dashboard.
5. Forgot password → email → reset works.
6. Upload a document **under 4 MB** (see the warning above); open it.
7. Trainer: create a session; mark attendance; create an assignment. Student: submit it. Trainer: review.
8. Role checks: a student opening `/admin` and a trainer opening `/admin/fees` are redirected.
9. Certificate PDF download and `/verify` (number + holder name) work.
10. Vercel → the deployment → **Logs**: no errors while you test.

Tell Claude what you saw. **Do not merge into `main` or add Production variables until the preview works.**

## Later: going to production (only after you confirm)

1. Create `briwon-production`, `link` it and `db push` (migrations only), create the admin, set Auth URLs and templates, configure SMTP.
2. Vercel → Environment Variables → add the four variables for **Production** with the production values; `NEXT_PUBLIC_SITE_URL` = `https://portal.briwonacademy.com`.
3. Vercel → Settings → Domains → add `portal.briwonacademy.com` and create the DNS record it shows.
4. Merge the tested branch into `main` (pull request on GitHub). That triggers the production deployment.
