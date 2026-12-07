# Deployment guide

How to ship this round (and any later round) without breaking the live portal. Detailed first-time setup stays in [DEPLOYMENT.md](./DEPLOYMENT.md) and [PRODUCTION_SUPABASE.md](./PRODUCTION_SUPABASE.md); this page is the checklist.

Order matters: **database first, then code.** The new pages read the new tables; the old pages do not, so running the SQL before merging is safe and changes nothing users see.

## 1. Environment variables (names only; values never in chat, commits or screenshots)

| Name | Scope in Vercel | Secret? | Needed for |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production + Preview | No | everything |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `_PUBLISHABLE_KEY`) | Production + Preview | No (RLS protects data) | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | Production + Preview, mark **Sensitive** | **Yes** | creating logins, invitations, WiFi check-in, username login |
| `NEXT_PUBLIC_SITE_URL` | Production | No | links in emails, certificate QR codes |
| `SMTP_USER`, `SMTP_PASS` | Production (optional) | `SMTP_PASS` **yes** | the portal's own emails through Gmail (App Password) |

No new variable is needed for this round. No payment-gateway keys exist or are needed.

## 2. Database migration (Supabase SQL editor, production project)

1. Supabase dashboard → the production project → **SQL Editor** → **New query**.
2. Paste the whole file `erp-lms-complete/step1-SAFE-lessons_installments_cert_decline.sql` (project files) → **Run**.
   - It first checks the older functions it needs exist. If anything is missing it stops with `STOPPED, nothing changed` and the list; send that message to Claude.
   - On success the last result shows 4 rows (`certificate_decisions`, `fee_installments`, `lesson_progress`, `lessons`) all with `rls = true`.
3. New query → paste `erp-lms-complete/step2-check-READONLY.sql` → **Run**. Expect `tables 4`, `tables without RLS 0`, `new policies 8`, `reject_certificate function ok`, and your usual course and fee counts.

Never run `supabase db reset` against a hosted project. The SQL above only creates new objects.

## 3. Code

1. Review the PR on GitHub (`claude/project-thread-p08b1a` → `main`). Vercel builds a **Preview** for it automatically.
2. Open the preview link, sign in as admin, and do the post-deployment tests below on the preview first.
3. Merge the PR. Vercel deploys `main` to Production.
4. Open `https://<your domain>/api/health`: expect `"ok": true` and the new commit.

## 4. Post-deployment test checklist (5 minutes)

- [ ] Admin → Courses & Modules → open a course → **Add lesson** under a module, leave it **Draft** → it shows a grey Draft badge.
- [ ] Publish it with the eye icon → confirm.
- [ ] Student (a test student enrolled in that course) → My course: the lesson appears, progress bar shows `0 of 1`, **Start** opens the lesson; **Mark as completed** works; the bell shows "New lesson".
- [ ] Mentor of that batch → Students → that student: "Course lessons" card shows the tick.
- [ ] Admin → Fees → a student → **Installment plan → Add installment**: the amount hint shows how much can still be planned; adding more than the payable fee is refused.
- [ ] The student's Fees page shows the plan with statuses.
- [ ] Admin → Certificates → **Decline** on a not-issued row with a reason → the student's Certificate page shows the reason.
- [ ] Old flows still work: student Punch In popup, admin record payment + receipt, Ask Briwon AI.

Remove or move to draft any test lesson afterwards (do not create fake records in production; use one real test account that the academy already keeps for checks).

## 5. Supabase production checklist
- [ ] Auth → Sign In / Providers → Email: **Allow new users to sign up = off**.
- [ ] Auth → URL Configuration: Site URL = production URL; redirect URLs include `https://<domain>/auth/confirm**`.
- [ ] Auth → leaked-password protection on; minimum password length ≥ 8.
- [ ] Database → backups available on the current plan (daily backups before real data).
- [ ] Storage: the 3 buckets are **private**.
- [ ] Integrations → Cron: jobs `briwon-daily-alerts`, `briwon-points-hourly`, `briwon-points-weekly`, `briwon-low-points-daily` active.

## 6. Vercel checklist
- [ ] Framework preset Next.js; build `next build`; Node 22.x.
- [ ] Variables in §1 present in the right scope; service-role key marked Sensitive and without `NEXT_PUBLIC_`.
- [ ] Production branch `main`. Never "Redeploy" the very first "Initial commit" deployment.

## 7. Rollback
- **Code**: Vercel → Deployments → the previous production deployment → **Promote to Production** (instant). Or revert the merge commit on GitHub.
- **Database**: not needed for a code rollback; the new tables are simply unused by the old code. If they must go, the header of each migration lists the exact `drop` statements for the **new** objects only. Do that only after exporting any lessons, installments or decisions you want to keep, and only with explicit approval.
