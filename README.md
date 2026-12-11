# Briwon Academy Student Portal

A student management and learning management web app for Briwon Academy, covering the full journey from admission to certificate and placement, for three roles: **Admin**, **Trainer** and **Student**.

Built with Next.js (App Router) + TypeScript + Tailwind CSS on Supabase (Postgres, Auth, Storage, Row Level Security).

- What is built and tested: [BUILD_PROGRESS.md](./BUILD_PROGRESS.md)
- Architecture, rules, security and deployment: [PROJECT_NOTES.md](./PROJECT_NOTES.md)

## Run it locally

You need **Node.js 20.9+** and **Docker** (for the local Supabase stack). Nothing here touches a real Supabase project or costs money.

```bash
npm install
npm run db:start          # starts local Supabase in Docker, applies migrations + seed
```

`db:start` prints your local keys (run `npx supabase status` to see them again). Create `.env.local` from the example and paste the **local** values in. Either key style works: the new `PUBLISHABLE_KEY` / `SECRET_KEY` or the older `ANON_KEY` / `SERVICE_ROLE_KEY`.

```bash
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
# NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
# NEXT_PUBLIC_SUPABASE_ANON_KEY=<PUBLISHABLE_KEY (sb_publishable_…) or ANON_KEY>
# SUPABASE_SERVICE_ROLE_KEY=<SECRET_KEY (sb_secret_…) or SERVICE_ROLE_KEY>   # server only, never NEXT_PUBLIC_
# NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

After pulling new migrations, run `npx supabase db reset` to rebuild the local database (this wipes local data and reloads the demo seed). Restart `npm run dev` after editing `.env.local`.

**Production:** merging to `main` deploys the website (Vercel) and applies new files in `supabase/migrations/` to the live database (GitHub Actions). Do not run migrations by hand in the SQL editor. Setup and details: [docs/AUTO_DEPLOY.md](docs/AUTO_DEPLOY.md).

```bash
npm run dev               # http://localhost:3000
```

### Demo accounts (local seed only)

All use the password `Briwon@2026`. These exist only in the local development database created by `supabase/seed.sql`; never load the seed into production.

| Role | Email |
| --- | --- |
| Admin | admin@example.com |
| Trainer | trainer@example.com, trainer2@example.com |
| Student | student@example.com (fully eligible for a certificate), student2@ … student5@example.com |

Emails sent by the local stack (invites, password resets) are captured by Mailpit at http://127.0.0.1:54324. No real email is sent.

## Ask Briwon AI — free inbuilt Briwon Academy Assistant

Every signed-in user gets the assistant (bottom-right button). It is **not** a paid AI service: there is no API key, no billing and no external AI call. It answers from the academy's own knowledge base with keyword and phrase matching (English, Hinglish and common Hindi words), and says so plainly when something is not in the knowledge base instead of guessing.

- **Knowledge base:** built-in answers in `src/lib/ai/academy-kb.ts` (academy, programs, topics, contact, portal how-tos) plus the admin guide in `src/lib/ai/knowledge.ts` for staff. Admins add or replace answers under **Settings → Briwon Assistant** (`/admin/settings/assistant`), stored in `assistant_kb_entries` (migration `20261203000100_assistant_knowledge.sql`). Fees, batch timings, trainer names and admission availability stay "not available yet" until an admin fills them in.
- **Students:** academy and portal questions, plus their own attendance, marks/progress, fees, certificate, points and pending assignments, read with their own session (RLS), so no other student's data can be returned. Attendance itself is only marked from the dashboard card (time + GPS/WiFi checks), never from the chat.
- **Admins:** the same answers, dashboard numbers, and four actions from typed or spoken commands: attendance ("sab present, Amit absent"), bonus points ("give 10 points to Rahul Sharma for helping"), announcements ("post an announcement for students: …") and admissions (name, email, phone, batch code, emergency contact). Each becomes a confirmation card; **nothing is saved until the admin presses Confirm & save**, which calls `runAssistantAction` (`src/lib/actions/assistant.ts`): admin-only, validates again, and runs the same server action (and audit log) as the portal's forms.
- **Voice:** the mic uses the browser's own speech recognition (Chrome, Edge, Safari). The हिं/EN button switches the language; English mode works best for student names.
- Code: matcher `src/lib/ai/matcher.ts`, command parsing `src/lib/ai/commands.ts`, answers `src/lib/ai/responder.ts`, route `src/app/api/assistant/route.ts`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit tests for the business rules (`src/lib/domain`) |
| `npm run test:integration` | Database, RLS and storage tests against the **local** stack (see below) |
| `npm run db:reset` | Re-create the local DB from migrations + seed |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` |

Integration tests refuse to run against anything other than `127.0.0.1`/`localhost`, need the local keys, and only run when you confirm the database is disposable (`SUPABASE_TEST_DISPOSABLE_DB=1`), because they add TEST rows and expect a fresh seed. See [TEST_DATA.md](./TEST_DATA.md) for how test data is labelled and removed:

```bash
npm run db:reset
SUPABASE_TEST_DISPOSABLE_DB=1 SUPABASE_TEST_ANON_KEY=<local anon key> SUPABASE_TEST_SERVICE_KEY=<local service key> npm run test:integration
```

## Project layout

```
supabase/migrations/   schema, business-rule functions, RLS policies, storage buckets
supabase/seed.sql      local demo data (development only)
supabase/templates/    invite + password-reset email templates
src/app/               pages and API routes (public, (portal)/admin|trainer|student|academics, api/)
src/lib/actions/       server actions (all writes go through these or SQL RPCs)
src/lib/domain/        pure business rules + unit tests
src/components/        UI kit, layout, charts
tests/integration/     database/RLS/storage tests
```
