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

## Ask Briwon AI (optional)

Admins get an "Ask Briwon AI" assistant (bottom-right button) that explains portal workflows and dashboard numbers, and can do routine data entry from typed or spoken commands (Hindi or English):

- **Voice:** the mic button uses the browser's own speech recognition (Chrome, Edge, Safari). The हिं/EN button switches the language. When a question was spoken, the answer is read aloud (speaker button in the header turns this off). No extra key is needed. The site's `Permissions-Policy` allows the microphone for this site only.
- **Tasks:** mark attendance for a session, award bonus points, publish an announcement, admit a student. The AI looks records up with read-only tools (`src/lib/ai/tools.ts`, run with the admin's own session so RLS applies) and then shows a confirmation card. **Nothing is saved until the admin presses Confirm & save**, which calls `runAssistantAction` (`src/lib/actions/assistant.ts`): admin-only, validates again, and runs the same server action the portal's forms use.
- Anything else (fees, certificates, edits, deletes, settings) is explained with steps and a link, not done by the AI.

| Variable | Where | Notes |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Server only (Vercel → Settings → Environment Variables) | An API key from the Claude Console (platform.claude.com) with API credit. A Claude Pro/Max subscription does **not** include API access. Never prefix it with `NEXT_PUBLIC_`. |
| `ANTHROPIC_MODEL` | Optional | Defaults to `claude-opus-5-5`. |

Without the key the portal works normally and the assistant shows a setup message. The assistant's knowledge of the portal lives in `src/lib/ai/knowledge.ts`; update it when features change.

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
