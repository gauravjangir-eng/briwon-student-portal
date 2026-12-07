# Advanced modules: how to put them on production

1. Merge PR 52 first, then PR 53.
2. In Supabase → SQL Editor, run these files **in this order**. After each one, run its `step2-check-READONLY.sql` and check the numbers.
   1. `erp-modules-b-d-k/step1-SAFE-timetable_helpdesk_notices.sql` (timetable, helpdesk, notices & events)
   2. `online-exams/step1-SAFE-online_exams.sql`
   3. `security-workflows/step1-SAFE-security_workflows.sql`
   4. `library-portfolio/step1-SAFE-library_portfolio.sql`
   5. `staff-assets/step1-SAFE-staff_assets.sql`
   6. `reports-gamification/step1-SAFE-gamification.sql`
3. Every file is additive, runs in one transaction and is safe to run twice. None deletes or rewrites existing data.
4. Before step 2, take a backup (see `backup-recovery/BACKUP_AND_RECOVERY.md`). Supabase does not back up a Free project automatically.
5. After deploy, switch on what you want:
   - Admin → Workflows: only "Class reminder" is on. All messages are in-app; no email, SMS or WhatsApp is sent.
   - Admin → Points → Badges: all badges are off. Check the thresholds first.
   - Library, assets, staff details and portfolios start empty. Nothing was invented.
