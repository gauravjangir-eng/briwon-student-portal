# Rollback runbook

What to do when a change makes the live portal worse. Pick the row that matches, then follow its section.
Backups themselves are in [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md).

| What went wrong | Undo with | Data lost? | Time |
| --- | --- | --- | --- |
| A page or button broke after a merge (code only) | Vercel instant rollback (section 1) | No | 1 minute |
| A merge changed the database (`supabase/migrations/`) and something now fails | Revert the PR **and** run that migration's rollback notes (section 2) | No, if done before people enter new data that depends on it | 10 minutes |
| One record was changed or deleted by mistake | Audit log, fix by hand (section 3) | No | minutes |
| Large data loss or a damaged database | Restore from backup (BACKUP_AND_RECOVERY.md section 5) | Everything after the backup | hours |

## Before every merge that touches the database

Merging to `main` runs new files in `supabase/migrations/` on production automatically
(`.github/workflows/supabase-migrate.yml`). So, before merging such a PR:

1. Look at the PR's "Supabase migrations" check: it lists the files that will run (dry run).
2. Take a fresh copy: `bash scripts/backup/db-dump.sh` (BACKUP_AND_RECOVERY.md section 3). On the Pro plan, Supabase's own daily backup also exists, but it can be up to 24 hours old.
3. Merge outside class hours if the migration changes permissions or attendance.

## 1. Code: Vercel instant rollback

1. Vercel → the portal project → **Deployments**.
2. Find the last deployment that worked (the one before the bad merge) → **⋯** → **Instant Rollback** (Vercel may call it "Promote" on some plans).
3. The live site switches back in about a minute. Nothing in the database changes.
4. Then revert the PR on GitHub (PR page → **Revert**) and merge the revert, so the next deploy does not bring the bad code back.

Note: an instant rollback does **not** undo a database migration. If the bad PR also changed the database, continue with section 2.

## 2. Database migration

Migrations are not undone automatically. Every migration file ends (or starts) with **rollback notes**: the SQL that removes only what that file added.

1. Open the migration file from the bad PR and read its rollback notes.
2. Run them in Supabase → SQL Editor. They only remove the new objects or permissions; they do not delete student data.
3. Remove that version from the history so the file can run again later after a fix:
   `delete from supabase_migrations.schema_migrations where version = '<version>';`
4. Revert the PR on GitHub (so the file is gone from `main`).

Example, for `20261219000100_harden_privileges.sql` (least-privilege change): if a public page or a feature now shows
"permission denied", give back only the one function or table it needs (`grant execute on function public.<name>(<args>) to anon;`),
and tell the developer which page failed. Do not undo the whole file.

## 3. One wrong record

Do not restore a backup for one record. Admin → **Audit log** shows the old and new values of every change to
students, fees, payments, attendance, results, certificates and settings. Put the old values back by hand.
Payments are never deleted: void the wrong one with a reason and enter it again.
