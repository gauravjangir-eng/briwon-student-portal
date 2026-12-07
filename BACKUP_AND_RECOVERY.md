# Backup and recovery

Status: **documented, not yet verified on production.** I could not open the production Supabase dashboard, so I do **not** know whether backups are switched on. Do not assume a backup exists just because the project is on Supabase. Work through section 1 and send me the results.

Checked against the Supabase docs on 7 Dec 2026 ([Database Backups](https://supabase.com/docs/guides/platform/backups)). Re-check that page before relying on it, because plans and prices change.

## 1. Verify what you actually have (do this first)

| # | Check | Where | Write down |
| --- | --- | --- | --- |
| 1 | Plan of the production project | Dashboard → Organization → Billing | Free / Pro / Team / Enterprise |
| 2 | Daily backups listed, with dates | Dashboard → Database → Backups → Scheduled backups | date of the newest backup and how many days are listed |
| 3 | Point-in-Time Recovery (PITR) | Dashboard → Database → Backups → Point in time | on/off, retention |
| 4 | Size of what needs backing up | SQL Editor → run `backup-recovery/check-backup-readiness-READONLY.sql` | database size, file counts per bucket |
| 5 | Your own off-site copy exists | section 3 below | date of the last copy and where it is stored |
| 6 | A restore was tested | section 5 below | date and result |

What the plans include, per the Supabase docs:

| Plan | Automatic daily backups | Kept for | PITR |
| --- | --- | --- | --- |
| Free | **none listed** (Supabase says to export your own with `db dump`) | none | no |
| Pro | yes | 7 days | paid add-on |
| Team | yes | 14 days | paid add-on |
| Enterprise | yes | up to 30 days | paid add-on |

- PITR is an add-on, about $100/month for 7 days of history (more for 14 or 28 days). It restores to any second, and the worst case is losing about 2 minutes of data. When PITR is on, Supabase stops taking daily backups and uses PITR instead.
- **Storage files are not in any database backup.** Photos, assignment files, certificates PDFs and support attachments in the buckets `student-files`, `course-files`, `admin-files` and `support-files` are only covered by the storage copy in section 3.
- Deleting the Supabase project deletes its backups too.

## 2. Recommended setup

1. Production on **Pro** at least, so daily backups exist (7 days).
2. Weekly (and before every `db push` or SAFE SQL file) your own off-site copy: database + storage, using the scripts below. Keep at least 4 weekly copies in encrypted storage that is not the same Supabase account (for example an encrypted drive or a private cloud folder with 2-step sign-in).
3. PITR only if losing up to a day of attendance, marks or fee entries is not acceptable. That is a cost decision for you.
4. A restore drill every 3 months (section 5).

## 3. Take your own backup (read-only)

Both scripts only **read**. They never change, delete or restore anything.

Database (roles, schema, data as 3 files plus checksums; needs Docker running and the project folder):

```bash
export SUPABASE_DB_URL='postgresql://postgres.<ref>:<db-password>@<pooler-host>:5432/postgres'   # Dashboard → Connect → Session pooler
bash scripts/backup/db-dump.sh          # writes backups/db-YYYYMMDD-HHMM/
```

Storage files (every object in every bucket, plus `manifest.json`):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service key> \
  node scripts/backup/storage-backup.mjs  # writes backups/storage-YYYYMMDD-HHMM/
```

- `backups/` is git-ignored. These files contain student personal data: store them encrypted, never in the repo, never in chat or email.
- Set the password and keys only in your own terminal. Never commit them.
- Tested on the local stack: the dump produced roles/schema/data with `CREATE TABLE … "public"."students"` and `COPY "public"."students"`; the storage script copied every file in the 4 buckets.

## 4. Migration history (how the schema is rebuilt)

- The schema is defined by the files in `supabase/migrations/` (in order). A new empty project is rebuilt with `npx supabase db push` (never `--include-seed`, never `supabase/seed.sql` in production; see `PRODUCTION_SUPABASE.md`).
- Changes applied by pasting a **step1-SAFE** SQL file into the SQL Editor are the same SQL as the matching migrations, but the SQL Editor does not record them in `supabase_migrations.schema_migrations`. Keep a note of which SAFE files were run and when:

| SAFE file | Same as migrations | Run on production (date) |
| --- | --- | --- |
| `erp-modules-b-d-k/step1-SAFE-timetable_helpdesk_notices.sql` | `20261208000100`, `…0200`, `…0300` | |
| `online-exams/step1-SAFE-online_exams.sql` | `20261209000100` | |
| `security-workflows/step1-SAFE-security_workflows.sql` | `20261210000100`, `…0200` | |

- If you later switch to `db push`, mark these as already applied first (`npx supabase migration repair --status applied <version>`), so they are not run twice. All SAFE files are safe to run twice anyway.

## 5. Recovery

**No restore is ever run without your explicit written approval.** A restore replaces the live database and the portal is offline while it runs. Anything written after the backup point (attendance, marks, payments) is lost unless it is entered again.

Decide which case you are in:

| Situation | What to do |
| --- | --- |
| One record deleted or changed by mistake | Do **not** restore. Find the old values in Admin → Audit log (every sensitive table is audit-logged) and fix the record by hand. |
| A bad migration / SAFE file | Each migration ends with rollback notes; they only remove the new objects. Ask me first. |
| Database damaged or large data loss | Restore to a **new** project first (section 5.1), check it, then decide. |
| Storage files lost | Upload them back from the latest `backups/storage-*` copy to the same bucket and path (`manifest.json` lists them). |

### 5.1 Restore drill / safe restore into a new project

1. Create a new, separate Supabase project (not production).
2. Restore into it:
   - from a Supabase backup: in the **production** project, Dashboard → Database → Backups, use the option to restore into a new project if your plan shows it (check the current docs; do not press a plain "Restore" there, which overwrites production); or
   - from your own copy:
     ```bash
     psql --single-transaction --variable ON_ERROR_STOP=1 \
       --file backups/db-…/roles.sql --file backups/db-…/schema.sql \
       --command 'SET session_replication_role = replica' \
       --file backups/db-…/data.sql \
       --dbname '<NEW project connection string>'
     ```
3. Run `check-backup-readiness-READONLY.sql` on both projects and compare the counts.
4. Point a test copy of the portal (`.env.local`) at the new project, sign in as an admin, open a student, the fees page and a certificate.
5. Write down the date and the result in section 1, row 6. Delete the drill project afterwards.

Restoring **in place** on production (Dashboard → Database → Backups → Restore) is only done after the drill above, with your approval, and preferably outside class hours.

## 6. What is not covered yet

- No automatic off-site copy is scheduled (the scripts are run by hand). A scheduled copy needs somewhere safe to store it, and that is your decision.
- Production backup status is unverified until section 1 is filled in.
