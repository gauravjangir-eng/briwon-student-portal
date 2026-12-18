-- =====================================================================
-- Student report, absent-today alert and security hardening (additive; safe to run more than once)
--
--   1. student_followups        admin notes per student ("called, parent says back Monday")
--                               with an optional follow-up date; reminder on that day
--   2. admin_student_report()   one row per active student: today's attendance, leave
--                               (current, upcoming, pending), 30-day attendance, absence
--                               streak, overdue fee, points, missed assignments, follow-up
--   3. academy_settings         require_admin_mfa (default on), admin_idle_minutes (30)
--   4. Admin change alerts      a new admin, a role change to/from admin, an admin
--                               (de)activated, an admin signing in on a new device:
--                               every admin gets a notification + a security event
--   5. Hardening                visitors who are not signed in (anon) can no longer call
--                               portal functions or read any table directly; only the two
--                               public pages (certificate check, public portfolio) remain
-- Rollback (manual) at the end of the file.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Follow-up notes
-- ---------------------------------------------------------------------
create table if not exists public.student_followups (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.students (id) on delete cascade,
  note          text not null check (length(trim(note)) between 2 and 1000),
  follow_up_on  date,
  status        text not null default 'open' check (status in ('open', 'done')),
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  done_by       uuid references public.profiles (id) on delete set null,
  done_at       timestamptz
);
create index if not exists student_followups_student_idx on public.student_followups (student_id, created_at desc);
create index if not exists student_followups_due_idx on public.student_followups (follow_up_on) where status = 'open';
alter table public.student_followups enable row level security;

drop policy if exists student_followups_admin on public.student_followups;
create policy student_followups_admin on public.student_followups for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Who wrote it and when cannot be faked; closing stamps who closed it.
create or replace function public.student_followups_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.student_id := old.student_id;
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.done_by := auth.uid(); new.done_at := now();
  elsif new.status = 'open' then
    new.done_by := null; new.done_at := null;
  end if;
  return new;
end $$;
drop trigger if exists student_followups_guard_trg on public.student_followups;
create trigger student_followups_guard_trg before insert or update on public.student_followups
  for each row execute function public.student_followups_guard();
drop trigger if exists student_followups_audit on public.student_followups;
create trigger student_followups_audit after insert or update or delete on public.student_followups
  for each row execute function public.audit_trigger();

grant select, insert, update, delete on public.student_followups to authenticated;
grant all on public.student_followups to service_role;

-- Morning reminder (9:00 AM IST): follow-ups due today or overdue, to the admin who wrote them
-- (or every admin when that person is gone). One notification per admin per day.
create or replace function public.followup_reminders_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count int := 0; r record;
begin
  for r in
    select coalesce(p.id, a.id) as recipient, count(*) as n
      from public.student_followups f
      left join public.profiles p on p.id = f.created_by and p.role = 'admin' and p.is_active
      left join public.profiles a on p.id is null and a.role = 'admin' and a.is_active
     where f.status = 'open' and f.follow_up_on is not null
       and f.follow_up_on <= (now() at time zone 'Asia/Kolkata')::date
     group by coalesce(p.id, a.id)
  loop
    if r.recipient is null then continue; end if;
    if exists (select 1 from public.notifications where recipient_id = r.recipient and type = 'followup'
                 and created_at > now() - interval '20 hours') then continue; end if;
    perform public.notify(r.recipient, 'followup', 'Student follow-ups due today',
      r.n || ' student follow-up(s) are due. Open Student Report to see them.', '/admin/student-report?view=followups');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke execute on function public.followup_reminders_internal() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-followups';
    perform cron.schedule('briwon-followups', '30 3 * * *', 'select public.followup_reminders_internal();');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. The report
-- ---------------------------------------------------------------------
create index if not exists leave_requests_student_dates_idx on public.leave_requests (student_id, start_date, end_date);
create index if not exists leave_requests_pending_idx on public.leave_requests (created_at) where status = 'pending';

drop function if exists public.admin_student_report(date);
create or replace function public.admin_student_report(p_day date default null)
returns table (
  student_id uuid, full_name text, student_code text, phone text, guardian_name text, guardian_phone text,
  batch_codes text, today_status text, today_starts_at timestamptz,
  leave_until date, leave_reason text, next_leave_from date, next_leave_to date,
  pending_leave_id uuid, pending_leave_from date, pending_leave_to date, pending_leave_reason text,
  rate_30 int, marked_30 int, absent_30 int, last_present date, absent_streak int, leave_days_month int,
  fee_overdue numeric, points int, missed_assignments int,
  followup_id uuid, followup_note text, followup_on date
)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz text := coalesce((select timezone from public.academy_settings where id = 1), 'Asia/Kolkata');
  v_day date := coalesce(p_day, (now() at time zone coalesce((select timezone from public.academy_settings where id = 1), 'Asia/Kolkata'))::date);
  v_from timestamptz;
  v_to timestamptz;
  v_month_start date := date_trunc('month', coalesce(p_day, (now() at time zone 'Asia/Kolkata')::date))::date;
  v_grace int := coalesce((select late_submission_grace_days from public.academy_settings where id = 1), 0);
begin
  if not (public.is_service_call() or public.is_admin()) then
    raise exception 'Only an admin can see the student report' using errcode = '42501';
  end if;
  v_from := (v_day::timestamp) at time zone v_tz;
  v_to := ((v_day + 1)::timestamp) at time zone v_tz;

  return query
  with st as (
    select s.id, s.full_name, s.student_code, s.phone, s.emergency_contact_name, s.emergency_contact_phone
      from public.students s
     where s.archived_at is null and s.status = 'active'
  ),
  enr as (
    select e.student_id, e.batch_id, e.enrolled_on, b.code
      from public.enrollments e join public.batches b on b.id = e.batch_id
     where e.status = 'active' and e.student_id in (select id from st)
  ),
  -- Today's classes per student, with that student's mark.
  today as (
    select en.student_id, cs.id as session_id, cs.starts_at, cs.ends_at, a.status as mark
      from enr en
      join public.class_sessions cs on cs.batch_id = en.batch_id and cs.status <> 'cancelled'
                                    and cs.starts_at >= v_from and cs.starts_at < v_to
      left join public.attendance a on a.session_id = cs.id and a.student_id = en.student_id
  ),
  today_agg as (
    select t.student_id, min(t.starts_at) as first_start,
           bool_or(t.mark = 'present') as any_present, bool_or(t.mark = 'late') as any_late,
           bool_or(t.mark = 'excused') as any_excused, bool_or(t.mark = 'absent') as any_absent,
           bool_or(t.mark is null and t.starts_at <= now()) as unmarked_started
      from today t group by t.student_id
  ),
  -- Last 30 days of classes (up to the report day), oldest first per student.
  past as (
    select en.student_id, cs.starts_at, cs.ends_at, a.status as mark
      from enr en
      join public.class_sessions cs on cs.batch_id = en.batch_id and cs.status <> 'cancelled'
                                    and cs.starts_at >= v_to - interval '30 days' and cs.starts_at < least(v_to, now())
                                    and (cs.starts_at at time zone v_tz)::date >= en.enrolled_on
      left join public.attendance a on a.session_id = cs.id and a.student_id = en.student_id
  ),
  past_agg as (
    select p.student_id,
           count(*) filter (where p.mark is not null)::int as marked,
           count(*) filter (where p.mark in ('present', 'late'))::int as attended,
           count(*) filter (where p.mark = 'absent')::int as absent
      from past p group by p.student_id
  ),
  -- Classes missed in a row: most recent classes that already ended, until the first present / late / leave.
  streak as (
    select x.student_id, count(*)::int as n
      from (
        select p.student_id, p.mark,
               sum(case when p.mark in ('present', 'late', 'excused') then 1 else 0 end)
                 over (partition by p.student_id order by p.starts_at desc rows unbounded preceding) as seen_ok
          from past p where p.ends_at <= now() or p.mark is not null
      ) x
     where x.seen_ok = 0 and (x.mark = 'absent' or x.mark is null)
     group by x.student_id
  ),
  last_seen as (
    select a.student_id, max((cs.starts_at at time zone v_tz)::date) as d
      from public.attendance a join public.class_sessions cs on cs.id = a.session_id
     where a.status in ('present', 'late') and a.student_id in (select id from st)
     group by a.student_id
  ),
  leave_now as (
    select distinct on (l.student_id) l.student_id, l.end_date, l.reason
      from public.leave_requests l
     where l.status = 'approved' and v_day between l.start_date and l.end_date
     order by l.student_id, l.end_date desc
  ),
  leave_next as (
    select distinct on (l.student_id) l.student_id, l.start_date, l.end_date
      from public.leave_requests l
     where l.status = 'approved' and l.start_date > v_day
     order by l.student_id, l.start_date
  ),
  leave_pending as (
    select distinct on (l.student_id) l.student_id, l.id, l.start_date, l.end_date, l.reason
      from public.leave_requests l
     where l.status = 'pending' and l.end_date >= v_day - 7
     order by l.student_id, l.start_date
  ),
  leave_month as (
    select l.student_id,
           sum(greatest(0, least(l.end_date, (v_month_start + interval '1 month - 1 day')::date) - greatest(l.start_date, v_month_start) + 1))::int as days
      from public.leave_requests l
     where l.status = 'approved' and l.end_date >= v_month_start and l.start_date < (v_month_start + interval '1 month')::date
     group by l.student_id
  ),
  fee as (
    select f.student_id, sum(greatest(0, f.total_amount - f.amount_paid - f.waived_amount)) as due
      from public.fees f where f.status = 'overdue' group by f.student_id
  ),
  pts as (
    select t.student_id, sum(t.points)::int as balance
      from public.points_transactions t where t.student_id in (select id from st) group by t.student_id
  ),
  missed as (
    select en.student_id, count(*)::int as n
      from enr en
      join public.assignments asg on asg.batch_id = en.batch_id and asg.status = 'published' and asg.is_required
                                  and asg.assigned_on >= en.enrolled_on
                                  and (case when asg.late_policy = 'none' then asg.deadline
                                            else asg.deadline + make_interval(days => v_grace) end) < now()
                                  and asg.deadline > now() - interval '60 days'
     where not exists (select 1 from public.submissions sb where sb.assignment_id = asg.id and sb.student_id = en.student_id)
     group by en.student_id
  ),
  fu as (
    select distinct on (f.student_id) f.student_id, f.id, f.note, f.follow_up_on
      from public.student_followups f where f.status = 'open'
     order by f.student_id, f.follow_up_on nulls last, f.created_at desc
  )
  select st.id, st.full_name, st.student_code, st.phone, st.emergency_contact_name, st.emergency_contact_phone,
         (select string_agg(distinct en.code, ', ') from enr en where en.student_id = st.id),
         case
           when ta.student_id is null then case when ln.student_id is not null then 'leave' else 'no_class' end
           when ta.any_present then 'present'
           when ta.any_late then 'late'
           when ta.any_excused or ln.student_id is not null then 'leave'
           when ta.any_absent then 'absent'
           when ta.unmarked_started then 'not_marked'
           else 'upcoming'
         end,
         ta.first_start,
         ln.end_date, ln.reason, lx.start_date, lx.end_date,
         lp.id, lp.start_date, lp.end_date, lp.reason,
         case when coalesce(pa.marked, 0) > 0 then round(pa.attended * 100.0 / pa.marked)::int end,
         coalesce(pa.marked, 0), coalesce(pa.absent, 0),
         ls.d, coalesce(sk.n, 0), coalesce(lm.days, 0),
         fe.due, coalesce(pt.balance, 0), coalesce(mi.n, 0),
         fu.id, fu.note, fu.follow_up_on
    from st
    left join today_agg ta on ta.student_id = st.id
    left join past_agg pa on pa.student_id = st.id
    left join streak sk on sk.student_id = st.id
    left join last_seen ls on ls.student_id = st.id
    left join leave_now ln on ln.student_id = st.id
    left join leave_next lx on lx.student_id = st.id
    left join leave_pending lp on lp.student_id = st.id
    left join leave_month lm on lm.student_id = st.id
    left join fee fe on fe.student_id = st.id
    left join pts pt on pt.student_id = st.id
    left join missed mi on mi.student_id = st.id
    left join fu on fu.student_id = st.id
   where exists (select 1 from enr en where en.student_id = st.id)
      or ln.student_id is not null or lp.id is not null
   order by st.full_name;
end $$;
revoke execute on function public.admin_student_report(date) from public, anon;
grant execute on function public.admin_student_report(date) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3. Admin sign-in settings
-- ---------------------------------------------------------------------
alter table public.academy_settings
  add column if not exists require_admin_mfa boolean not null default true,
  add column if not exists admin_idle_minutes int not null default 30;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'academy_settings_admin_idle_minutes_check') then
    alter table public.academy_settings add constraint academy_settings_admin_idle_minutes_check
      check (admin_idle_minutes between 0 and 480);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Admin change alerts
-- ---------------------------------------------------------------------
alter table public.security_events drop constraint if exists security_events_event_type_check;
alter table public.security_events add constraint security_events_event_type_check check (event_type in (
  'login_success', 'login_failed', 'logout', 'login_inactive', 'device_blocked', 'suspicious_activity',
  'sessions_revoked', 'password_changed', 'mfa_failed', 'admin_change', 'admin_new_device', 'idle_logout'));

create or replace function public.notify_admins(p_title text, p_body text, p_link text, p_except uuid default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.notifications (recipient_id, type, title, body, link)
  select p.id, 'security', p_title, p_body, p_link
    from public.profiles p where p.role = 'admin' and p.is_active and p.id is distinct from p_except;
$$;
revoke execute on function public.notify_admins(text, text, text, uuid) from public, anon, authenticated;

create or replace function public.profiles_admin_alert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_by text := coalesce((select full_name from public.profiles where id = auth.uid()), 'the system');
  v_who text := coalesce(nullif(new.full_name, ''), new.email);
  v_msg text;
begin
  if tg_op = 'INSERT' then
    if new.role = 'admin' then v_msg := format('%s was added as an admin by %s.', v_who, v_by); end if;
  elsif new.role = 'admin' and old.role <> 'admin' then
    v_msg := format('%s was made an admin by %s.', v_who, v_by);
  elsif old.role = 'admin' and new.role <> 'admin' then
    v_msg := format('%s is no longer an admin (changed by %s).', v_who, v_by);
  elsif new.role = 'admin' and old.is_active and not new.is_active then
    v_msg := format('Admin %s was deactivated by %s.', v_who, v_by);
  elsif new.role = 'admin' and not old.is_active and new.is_active then
    v_msg := format('Admin %s was activated again by %s.', v_who, v_by);
  end if;
  if v_msg is null then return new; end if;
  insert into public.security_events (event_type, severity, profile_id, details)
  values ('admin_change', 'warning', new.id, jsonb_build_object('message', v_msg, 'by', auth.uid()));
  perform public.notify_admins('Admin access changed', v_msg, '/admin/security', auth.uid());
  return new;
end $$;
drop trigger if exists profiles_admin_alert_trg on public.profiles;
create trigger profiles_admin_alert_trg after insert or update of role, is_active on public.profiles
  for each row execute function public.profiles_admin_alert();

-- Same as before, plus: an admin signing in from a browser that admin never used before
-- (details.device, a hash of the browser's random id) alerts every admin.
create or replace function public.log_security_event(p_event text, p_profile uuid default null, p_login_hash text default null,
  p_ip_hash text default null, p_user_agent text default null, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_fail_account int := 0;
  v_fail_ip int := 0;
  v_device text := nullif(p_details ->> 'device', '');
  v_name text;
begin
  if not public.is_service_call() then raise exception 'Not allowed' using errcode = '42501'; end if;

  if p_event = 'login_success' and p_profile is not null and v_device is not null
     and exists (select 1 from public.profiles where id = p_profile and role = 'admin')
     and not exists (select 1 from public.security_events where profile_id = p_profile and event_type = 'login_success'
                       and details ->> 'device' = v_device) then
    -- The very first sign-in we ever log for this admin is not "new": nothing to compare with.
    if exists (select 1 from public.security_events where profile_id = p_profile and event_type = 'login_success') then
      select coalesce(nullif(full_name, ''), email) into v_name from public.profiles where id = p_profile;
      insert into public.security_events (event_type, severity, profile_id, ip_hash, user_agent, details)
      values ('admin_new_device', 'warning', p_profile, p_ip_hash, left(p_user_agent, 200), jsonb_build_object('device', v_device));
      perform public.notify_admins('Admin signed in on a new device',
        format('%s signed in from a new browser or device. If this was not them, end their sessions on the Security page.', v_name),
        '/admin/security', null);
    end if;
  end if;

  insert into public.security_events (event_type, severity, profile_id, login_hash, ip_hash, user_agent, details)
  values (p_event, case when p_event in ('login_failed', 'device_blocked', 'login_inactive', 'mfa_failed') then 'warning' else 'info' end,
          p_profile, p_login_hash, p_ip_hash, left(p_user_agent, 200), coalesce(p_details, '{}'));

  if p_event = 'login_failed' then
    select count(*) into v_fail_account from public.security_events
     where event_type = 'login_failed' and created_at > now() - interval '15 minutes'
       and ((p_profile is not null and profile_id = p_profile) or (p_profile is null and p_login_hash is not null and login_hash = p_login_hash));
    if p_ip_hash is not null then
      select count(*) into v_fail_ip from public.security_events
       where event_type = 'login_failed' and created_at > now() - interval '15 minutes' and ip_hash = p_ip_hash;
    end if;
    if (v_fail_account >= 5 or v_fail_ip >= 10) and not exists (
        select 1 from public.security_events where event_type = 'suspicious_activity' and created_at > now() - interval '1 hour'
          and ((p_profile is not null and profile_id = p_profile) or (p_ip_hash is not null and ip_hash = p_ip_hash))) then
      insert into public.security_events (event_type, severity, profile_id, login_hash, ip_hash, details)
      values ('suspicious_activity', 'critical', p_profile, p_login_hash, p_ip_hash,
              jsonb_build_object('reason', case when v_fail_account >= 5 then 'many failed sign-ins for one account' else 'many failed sign-ins from one network' end,
                                 'failures_15_min', greatest(v_fail_account, v_fail_ip)));
      insert into public.notifications (recipient_id, type, title, body, link)
      select p.id, 'security', 'Suspicious sign-in activity',
             case when v_fail_account >= 5 then v_fail_account || ' failed sign-ins for one account in 15 minutes'
                  else v_fail_ip || ' failed sign-ins from one network in 15 minutes' end, '/admin/security'
      from public.profiles p where p.role = 'admin' and p.is_active;
    end if;
  end if;
end $$;
revoke execute on function public.log_security_event(text, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.log_security_event(text, uuid, text, text, text, jsonb) to service_role;
create index if not exists security_events_profile_device_idx on public.security_events (profile_id, (details ->> 'device'))
  where event_type = 'login_success';

-- ---------------------------------------------------------------------
-- 5. Hardening: nothing for visitors who are not signed in
-- ---------------------------------------------------------------------
-- Tables: signed-out visitors never read tables directly (public pages use the two functions below).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Functions: every portal function stays callable by signed-in people (each checks the role inside),
-- but not by anon. Trigger functions cannot be called directly and are left as they are.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and p.prorettype <> 'trigger'::regtype
       and p.proname not in ('verify_certificate', 'public_portfolio')
       and has_function_privilege('anon', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

-- Rollback (manual):
--   drop function public.admin_student_report(date); drop table public.student_followups;
--   drop function public.followup_reminders_internal(); select cron.unschedule('briwon-followups');
--   drop trigger profiles_admin_alert_trg on public.profiles; drop function public.profiles_admin_alert();
--   alter table public.academy_settings drop column require_admin_mfa, drop column admin_idle_minutes;
--   (log_security_event: re-run its definition from 20261210000100_security_monitoring.sql)
