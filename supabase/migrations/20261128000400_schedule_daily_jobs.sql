-- =====================================================================
-- Run the points and alert jobs on a schedule inside the database
-- (pg_cron, included free with Supabase), so nobody has to press
-- "Run daily alerts" every day.
--
--  * briwon-points-hourly  at minute 5 of every hour: finalise classes that
--    ended more than 24 hours ago and apply "missed assignment" penalties.
--    Safe to run any number of times: each event can only score once.
--  * briwon-daily-alerts   at 07:00 IST (01:30 UTC): low-attendance warnings,
--    deadline reminders, low-performance alerts.
-- The button on the admin dashboard still works for running them by hand.
-- Jobs run as the database owner, which the functions accept as a trusted caller.
-- =====================================================================
create extension if not exists pg_cron;

select cron.schedule('briwon-points-hourly', '5 * * * *', $$select public.run_points_jobs();$$);
select cron.schedule('briwon-daily-alerts', '30 1 * * *', $$select public.run_daily_alerts();$$);
