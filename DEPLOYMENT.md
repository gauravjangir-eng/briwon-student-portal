# Vercel preview with a staging database

Updated 29 Nov 2026 for branch `claude/project-thread-3nzqxh` (on GitHub at commit `65f4df6` or later).

The goal: a **Preview** copy of the portal on Vercel that talks only to a **staging** Supabase project with test data. No production database exists yet, and nothing here creates one or deploys to production.

```
Your laptop  ──git push──►  GitHub branch claude/project-thread-3nzqxh
                                   │
                                   ▼
                     Vercel PREVIEW deployment  ──►  Supabase "briwon-staging" (test data only)

GitHub main (only a .gitignore today)  ──►  Vercel PRODUCTION  (not used until you merge, much later)
```

Buttons and menu names below match the Supabase and Vercel dashboards as of late 2026; if a label differs slightly, look for the closest match.

## What the project needs

| Setting | Value |
| --- | --- |
| Framework | **Next.js 15.5** (App Router). Vercel detects it automatically. |
| Install / build / output | Vercel defaults (`npm install`, `next build`, `.next`) |
| Root directory | `./` |
| Node.js version | **22.x** |
| Function region | **Mumbai (bom1)**, next to the Supabase project |
| `vercel.json` | not needed |

### Environment variables (names only; values never go in chat, commits or screenshots)

| Name | Secret? | Staging value comes from |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | staging project → Project Settings → Data API → **Project URL** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No (RLS protects data) | staging project → Project Settings → API Keys → **Publishable** key (or legacy *anon*) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | staging project → Project Settings → API Keys → **Secret** key (or legacy *service_role*). Mark **Sensitive** in Vercel. Never add a `NEXT_PUBLIC_` prefix. |
| `NEXT_PUBLIC_SITE_URL` | No | The preview address (Part C, step 4) |
| `SMTP_USER`, `SMTP_PASS` | `SMTP_PASS` **Yes** | Optional, free. A Gmail address and its App Password, so the portal sends the "aapko access diya gaya hai" email itself. Without them Supabase's built-in email is used, which only reaches the Supabase project's own team members. |

The secret key is read only in `src/lib/supabase/admin.ts`, which is marked server-only, so the build fails if browser code ever imports it.

## How "preview uses staging only" is guaranteed

1. In Vercel, every variable is ticked for **Preview only**. Production has **no** variables at all until go-live, so even an accidental production build could not reach any database.
2. Only one Supabase project exists for now (`briwon-staging`). There is nothing production to leak into.
3. Don't use the **Supabase ↔ Vercel integration** (the "Connect to Vercel" button in Supabase or "Supabase" in the Vercel Marketplace). It writes the same keys into Production and Preview at once. Add the variables by hand as below.
4. After deploying, the portal's **Settings** page shows *Connected database: `<staging-ref>.supabase.co` (hosted)*. That is your proof.

---

## Part A. Create the staging Supabase project (about 10 minutes)

1. Open https://supabase.com/dashboard and sign in.
2. Click **New project**.
   - Organization: yours. Name: **`briwon-staging`**.
   - Database password: click **Generate a password** and save it in your password manager. You need it once in Part B.
   - Region: **South Asia (Mumbai)**. Plan: **Free** is fine for staging.
   - Click **Create new project** and wait until the dashboard says the project is ready (1–2 minutes).
3. Note the **project ref**: it is the random part of the dashboard address, `supabase.com/dashboard/project/<ref>`. It isn't secret.

## Part B. Put the database structure into staging (from your laptop)

Open a terminal in the project folder (`briwon-portal-code`). These commands talk to the **staging** project only; your local Docker database is not touched.

1. Sign the CLI in to Supabase (a browser window opens; approve it):
   ```powershell
   npx supabase login
   ```
2. Link the folder to staging (asks for the staging database password from Part A):
   ```powershell
   npx supabase link --project-ref <staging ref>
   ```
3. See what would run, without changing anything. It should list the 23 migration files:
   ```powershell
   npx supabase db push --dry-run
   ```
4. Apply them:
   ```powershell
   npx supabase db push
   ```
   This creates the tables, security rules, storage buckets and the two scheduled jobs. It does **not** load `seed.sql` (demo accounts with a known password); never add `--include-seed`. If it stops with an error about `pg_cron`, open the staging dashboard → **Database → Extensions**, switch on **pg_cron**, and run the command again.

Never run `supabase db reset --linked`, `seed.sql`, the integration tests or `scripts/test-data` against a hosted project.

## Part C. Staging sign-in settings (Supabase dashboard, staging project)

1. **Authentication → Sign In / Providers → Email**: turn **Allow new users to sign up** **off**. Click **Save**.
2. **Authentication → Emails → Templates**:
   - *Invite user*: replace the body with the contents of `supabase/templates/invite.html`. **Save**.
   - *Reset password*: replace the body with `supabase/templates/recovery.html`. **Save**.
3. **Authentication → Multi-Factor**: check **TOTP (App Authenticator)** is enabled.
4. **Authentication → URL Configuration**: leave for now; you fill it in Part F once you know the preview address.

The built-in email sender only sends a few emails an hour. That is enough for preview testing.

## Part D. Create the Vercel project without anything going live

1. Open https://vercel.com/new and sign in with **GitHub**.
2. Under **Import Git Repository**, find **briwon-student-portal**. If it isn't listed, click **Adjust GitHub App Permissions**, choose **Only select repositories**, pick `gauravjangir-eng/briwon-student-portal`, **Save**, and come back.
3. Click **Import** next to it.
4. On the configure screen:
   - Project Name: `briwon-student-portal`
   - Framework Preset: **Next.js**
   - Root Directory: `./`
   - Build and Output Settings: leave as they are
   - Environment Variables: **leave empty**
   - Click **Deploy**.
5. **This first build is expected to fail**, and that is the safe outcome. Vercel always builds the `main` branch first, and `main` only contains a `.gitignore`, so there is no app to build and nothing goes live. Click **Continue to Dashboard** (or open the project from https://vercel.com/dashboard).

## Part E. Project settings (Vercel → your project → **Settings**)

1. **Environments → Production → Branch Tracking**: Production branch is **`main`**. (Older layout: **Git → Production Branch**.) Every other branch, including `claude/project-thread-3nzqxh`, becomes a Preview.
2. **Build and Deployment → Node.js Version**: **22.x** → **Save**.
3. **Functions → Function Region**: **Mumbai, India (bom1)** → **Save**.
4. **Deployment Protection → Vercel Authentication**: **On** (Standard Protection). Only people signed in to your Vercel team can open previews.
5. **Environment Variables**: add the four variables. For each one:
   - Click **Add New** (or **Add Environment Variable**).
   - **Key**: the name from the table above.
   - **Value**: copy it from the **staging** Supabase project and paste it straight in.
   - **Environments**: untick **Production** and **Development**; leave only **Preview** ticked.
   - For `SUPABASE_SERVICE_ROLE_KEY` only: switch on **Sensitive**.
   - **Save**.

   For `NEXT_PUBLIC_SITE_URL` use `https://example.invalid` as a placeholder for now; you replace it in Part F.

   When you're done, the list shows four variables, each labelled **Preview** only. If any says *Production* or *All Environments*, edit it.

## Part F. Deploy the preview

1. Go to the **Deployments** tab → **Create Deployment** (top right; in some layouts it's under the **⋯** menu).
2. Type the branch name `claude/project-thread-3nzqxh` → **Create Deployment**. (Pushing a new commit to that branch also starts a preview by itself.)
3. Wait 2–4 minutes for **Ready**. Check that the deployment shows **Preview**, not Production.
4. Open the deployment and copy the **branch domain**. It looks like `briwon-student-portal-git-claude-project-thread-3nzqxh-<team>.vercel.app` and stays the same for every new deploy of this branch (Vercel shortens very long names; use exactly what it shows).
5. **Settings → Environment Variables** → `NEXT_PUBLIC_SITE_URL` → **Edit** → `https://<that branch domain>` (Preview only) → **Save**.
6. **Supabase staging → Authentication → URL Configuration**:
   - **Site URL**: `https://<that branch domain>` → **Save**.
   - **Redirect URLs → Add URL**: `https://<that branch domain>/auth/confirm**` → **Save**.
7. Back in Vercel → **Deployments** → the newest preview → **⋯ → Redeploy** (leave "Use existing Build Cache" off). The `NEXT_PUBLIC_` values are built into the app, so a redeploy is needed after changing them.

## Part G. First admin on staging

1. Supabase staging → **Authentication → Users → Add user → Send invitation** → an email address you own.
2. **SQL Editor → New query**, run (with that email):
   ```sql
   update public.profiles set role = 'admin' where email = '<your email>';
   ```
3. Open the invitation email → the link opens the **preview** site → set a password → you land on the admin dashboard.

The local logins (`admin@example.com` / `Briwon@2026`) don't exist on staging and must not work there.

## Part H. Test the preview

Use **TEST**-labelled records only.
1. **Settings** shows *Connected database: `<staging ref>.supabase.co` (hosted)*. If it shows anything else, stop and check the variables.
2. Sign in, refresh, sign out; open `/admin` while signed out → sign-in page.
3. Settings: campus location and radius.
4. Create a TEST course, TEST batch, a trainer and a TEST student. For the invite test use an email address you own.
5. Invite → email arrives → link opens the preview → set password → student dashboard. Forgot password works too.
6. **Uploads larger than 4.5 MB** (Vercel's limit for requests to the server): as the student upload a 6–9 MB PDF under Documents → it appears and opens. Try an 11 MB file → refused.
7. Trainer: create a class, mark attendance, create an assignment; student submits; trainer reviews; the student gets a points notification.
8. Wrong-role pages redirect (student → `/admin`, trainer → `/admin/fees`).
9. Certificate PDF and `/verify` (number + holder's name).
10. Admin → **Account → Set up two-step sign-in** → sign out and in again with the code.
11. Supabase staging → **Integrations → Cron** (or SQL: `select jobname, active from cron.job;`): both jobs active; next day, runs show *succeeded*.
12. Vercel → the deployment → **Logs**: no errors while you test.

Tell Claude what you saw. **Don't merge into `main` or add Production variables until the preview works.**

## Later: production (only after you confirm the preview)

Follow [PRODUCTION_SUPABASE.md](./PRODUCTION_SUPABASE.md): a separate `briwon-production` project, migrations only, SMTP, Production-only variables in Vercel, your domain, and finally merging the pull request into `main`.
