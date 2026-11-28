# Test data strategy

## Where test data lives

| Environment | Database | What belongs there |
| --- | --- | --- |
| **Development (now)** | Local Supabase in Docker on Parth's laptop (`npx supabase start`, port 54322) | Demo seed data and test records only |
| **Production (later)** | A separate hosted Supabase project (not created yet) | Real academy records only. **Never** run `supabase/seed.sql`, the integration tests or the test-data script against it. |

The only database that exists today is the local development one. A review on 28 Nov 2026 found **no real student records** in it: all 20 students, 24 logins and 2 trainers use `@example.com` addresses or `TEST` names.

## The three kinds of non-real data

### 1. Demo seed data (keep)

Created by `supabase/seed.sql` when the local database is reset. Fictional people with `@example.com` emails and fixed IDs (students `50000000-…`, batches `b0000000-…`, courses `c0000000-…`). Logins use the password `Briwon@2026`.
- Students: Aarav Sharma, Diya Patel, Kabir Singh, Meera Iyer, Ishaan Gupta, Sara Khan
- Trainers: Ananya Mehta, Rohan Verma · Admin: Academy Admin
- Courses: Full Stack Web Development, UI/UX Design, Data Analytics · Batches: FSWD-2026-A, UIUX-2026-A, DA-2026-A
- Enquiries: Kabir Singh, Ishita Rao, Nikhil Joshi, Sana Khan
- Receipts BRI-RCPT-2026-0001 … 0005, certificate BRI-CERT-2026-0001, placements at "Example Tech" and "Sample Systems", internship "Frontend intern" at "Demo Labs Pvt Ltd"

This is the shared demo the app is tested against. The cleanup script never touches it.

### 2. TEST records from manual testing (remove when done)

Everything named or coded `TEST`: TEST Student One (BRI-2026-0007), TEST Enquiry Two (BRI-2026-0009), TEST Course One (TEST-C1), batches TEST-B1 and TEST-B2 (with everything in them, e.g. the "dm 1" assessment in TEST-B1), TEST assignments, sessions, projects, assessments, TEST Internship, the TEST Company placement, the mock interview, TEST documents, payment BRI-RCPT-2026-0010 and their points.

### 3. Leftovers from automated test runs (remove)

The integration tests were run several times against this database, which they are not meant for. They left:
- 12 students called **"Test Admission"** in DA-2026-A (₹50,000 fee each, inflating outstanding fees)
- assignments called **"Policy none/grace …"** and sessions called **"Test 0/14/15/30…"** and **"Other"** in the demo batches
- 15 enquiries called **"Timeline Lead"**
- 14 logins `invite.<number>@example.com`
- points given to demo students from those records (Aarav and Diya)
- on Sara Khan's demo fee: 4 voided test payments and a test waiver (these stay; only a database reset restores her original fee)

From now on the integration tests name everything they create `TEST …` and **refuse to run** unless you set `SUPABASE_TEST_DISPOSABLE_DB=1`, which you should only do right after a reset.

## How to create test records

Use the normal app screens (as admin, trainer or student), and label everything so it cannot be mistaken for a real record:
- Names start with **`TEST `** (people, courses, assignments, sessions, projects, assessments, enquiries, companies).
- Codes start with **`TEST-`** (course and batch codes), e.g. `TEST-B3`.
- Emails are **`test.<something>@example.com`** (example.com can never receive mail).
- Put test students in a **TEST batch** where possible, so they don't change demo batch numbers.
- Never use a real person's name, phone number or email.

## How to see and remove test data (development only)

All commands run from the project folder and only talk to the **local** database container, never a hosted one.

```bash
node scripts/test-data/test-data.mjs
```
Shows how many test rows exist in each table. Changes nothing.

```bash
node scripts/test-data/test-data.mjs --rehearse
```
Runs the full cleanup inside a transaction and then rolls it back, to prove it would work. Changes nothing.

```bash
node scripts/test-data/test-data.mjs --apply --yes-delete-test-data
```
Deletes the test data (kinds 2 and 3) in one transaction: either everything is removed or nothing is. Demo seed data and anything not matching the rules in `scripts/test-data/test-data.sql` is kept. The audit log keeps a record of the deletions.

To go back to a completely clean demo database instead (this **wipes everything** in the local database, including anything you entered by hand):
```bash
npx supabase db reset
```

## Automated tests

| Command | Safe on your working database? |
| --- | --- |
| `npm test` (unit tests) | Yes, no database |
| `npm run lint`, `npm run typecheck` | Yes |
| `SUPABASE_TEST_DISPOSABLE_DB=1 npm run test:integration` | **No.** Only straight after `npx supabase db reset` |
