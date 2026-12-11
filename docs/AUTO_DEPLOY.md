# Automatic deploys: website and database

Merging a pull request into `main` now updates both halves of the portal by itself:

| Part | What does it | When |
| --- | --- | --- |
| Website (Next.js) | Vercel's GitHub integration | every push to `main` |
| Database (Supabase) | `.github/workflows/supabase-migrate.yml` | every push to `main` that adds or changes a file in `supabase/migrations/` |

Nobody needs to paste SQL into the Supabase SQL editor any more. **Please don't**: the
workflow keeps a record of what ran, and a file run by hand is not in that record.

## How the database part works

1. A pull request that touches `supabase/migrations/` gets a **dry run** check. It lists the
   SQL files that will run after merge and changes nothing.
2. After merge, the workflow runs each new file in date order, each in its own transaction,
   and records it in `supabase_migrations.schema_migrations` (the Supabase CLI's own table).
3. If a file fails, that file is rolled back, the run stops with a red ❌ in the Actions tab,
   and nothing after it runs. Fix the SQL in a new pull request and merge again.

The first run also handles everything that was applied by hand before this existed: for each
older file it checks whether the tables and functions are already there
(`scripts/db/baseline-probes.mjs`). If yes it only records the file; if not, it runs it.

## One-time setup: the `SUPABASE_DB_URL` secret

1. Supabase dashboard > your project > **Connect** (top bar) > **Connection string** tab.
2. Pick **Session pooler** (not "Direct connection": GitHub's servers cannot reach that one).
   Copy the URI. It looks like
   `postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`.
3. Replace `[YOUR-PASSWORD]` with the database password. If you don't remember it, reset it at
   Project Settings > Database > Reset database password. Use only letters and numbers so it
   needs no escaping. Resetting it does not affect the website, which uses API keys.
4. GitHub repo > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
   Name: `SUPABASE_DB_URL`. Value: the full URI from step 3. Save.

## Running it by hand

GitHub repo > **Actions** > **Supabase migrations** > **Run workflow**. "Only show what would run"
is ticked by default (safe preview). Untick it to apply.

## Adding a database change

Add a new file `supabase/migrations/<YYYYMMDDHHMMSS>_<what>.sql` with a timestamp later than
every existing file. Write it so it can run on the live database (`create table if not exists`,
`add column if not exists`, `create or replace function`). Merge, and it goes live.
