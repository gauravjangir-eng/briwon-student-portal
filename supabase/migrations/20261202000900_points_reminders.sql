-- =====================================================================
-- Points reminders
--
-- Sends every active student (with a portal account) a notification with
-- their current points balance, so points stay visible and students are
-- nudged to keep earning them.
--
--  * points_send_reminders()        admin button on Points → Overview.
--                                   Refuses a second send within 10 minutes.
--  * briwon-points-weekly (pg_cron) every Monday 09:00 IST (03:30 UTC).
--
-- Only adds functions and a schedule. No table, column or policy changes.
-- =====================================================================

-- Internal: insert one reminder per active student. Not callable by users.
create or replace function public.points_reminders_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count int;
begin
  insert into public.notifications (recipient_id, type, title, body, link)
  select s.profile_id,
         'points_reminder',
         'You have ' || b.balance || ' point' || case when b.balance in (1, -1) then '' else 's' end,
         case
           when b.balance <= 0 then 'Attend every class on time and submit work before the deadline to start earning points.'
           else 'Keep it up! Attend on time and submit before the deadline to earn more points.'
         end,
         '/student/points'
  from public.students s
  cross join lateral (
    select coalesce(sum(t.points), 0)::int as balance from public.points_transactions t where t.student_id = s.id
  ) b
  where s.profile_id is not null and s.archived_at is null and s.status = 'active';
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.points_reminders_internal() from public, anon, authenticated;

-- Admin: send reminders now. Returns how many students were reminded.
create or replace function public.points_send_reminders()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count int;
begin
  if not (public.is_service_call() or public.is_admin()) then
    raise exception 'Only an admin can send points reminders' using errcode = '42501';
  end if;
  if exists (select 1 from public.notifications where type = 'points_reminder' and created_at > now() - interval '10 minutes') then
    raise exception 'Points reminders were sent a few minutes ago. Try again in 10 minutes.' using errcode = 'P0001';
  end if;
  v_count := public.points_reminders_internal();
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'points_reminder', 'points', null, jsonb_build_object('students', v_count));
  return v_count;
end $$;
revoke execute on function public.points_send_reminders() from public, anon;
grant execute on function public.points_send_reminders() to authenticated, service_role;

-- Weekly automatic reminder (Monday 09:00 IST).
select cron.schedule('briwon-points-weekly', '30 3 * * 1', $$select public.points_reminders_internal();$$);
