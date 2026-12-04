-- =====================================================================
-- Join requests (one shareable link) and low-points alerts
--
-- 1. access_requests: anyone with the portal's /join link asks for access
--    as a student, mentor or admin. Only admins can read or decide them.
--    Rows are written by the portal server (service role) after its own
--    checks and rate limits, never directly by the browser.
-- 2. academy_settings.low_points_threshold / points_goal: editable in
--    Admin -> Settings. Students below the threshold see a "work more"
--    hint; admins get one alert a day listing them.
-- 3. low_points_alerts_internal() + daily schedule (10:00 IST).
--
-- Only adds a table, two columns, functions and a schedule. Nothing is
-- changed or deleted in existing data. Safe to run more than once.
-- =====================================================================

-- 1. Join requests ----------------------------------------------------
create table if not exists public.access_requests (
  id              uuid primary key default gen_random_uuid(),
  full_name       text not null check (length(trim(full_name)) between 2 and 120),
  email           text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone           text not null,
  requested_role  text not null default 'student' check (requested_role in ('student', 'mentor', 'admin')),
  course_id       uuid references public.courses (id) on delete set null,
  message         text check (message is null or length(message) <= 1000),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_role   text check (approved_role in ('student', 'mentor', 'admin')),
  profile_id      uuid references public.profiles (id) on delete set null,
  decided_by      uuid references public.profiles (id) on delete set null,
  decided_at      timestamptz,
  decision_note   text check (decision_note is null or length(decision_note) <= 500),
  ip_hash         text,
  created_at      timestamptz not null default now()
);
-- One open request per email.
create unique index if not exists access_requests_pending_email_idx
  on public.access_requests (lower(email)) where status = 'pending';
create index if not exists access_requests_status_idx on public.access_requests (status, created_at desc);
create index if not exists access_requests_ip_idx on public.access_requests (ip_hash, created_at);

alter table public.access_requests enable row level security;

drop policy if exists access_requests_admin_select on public.access_requests;
create policy access_requests_admin_select on public.access_requests
  for select to authenticated using ((select public.is_admin()));
drop policy if exists access_requests_admin_update on public.access_requests;
create policy access_requests_admin_update on public.access_requests
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- No insert/delete policies: the portal server inserts with the service role.

revoke all on public.access_requests from anon;
grant select, update on public.access_requests to authenticated;
grant all on public.access_requests to service_role;

-- 2. Points settings ---------------------------------------------------
alter table public.academy_settings
  add column if not exists low_points_threshold int not null default 10
    check (low_points_threshold between -1000 and 10000);
alter table public.academy_settings
  add column if not exists points_goal int not null default 100
    check (points_goal between 1 and 100000);

-- 3. Daily low-points alert to admins ---------------------------------
-- Students admitted at least 7 days ago whose balance is below the threshold.
create or replace function public.low_points_students(p_limit int default 200)
returns table (student_id uuid, full_name text, student_code text, balance int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_threshold int;
begin
  if not (public.is_service_call() or public.is_admin()) then
    raise exception 'Only an admin can see this list' using errcode = '42501';
  end if;
  select coalesce(low_points_threshold, 10) into v_threshold from public.academy_settings where id = 1;
  return query
    select s.id, s.full_name, s.student_code, coalesce(b.balance, 0)::int
      from public.students s
      left join lateral (
        select sum(t.points)::int as balance from public.points_transactions t where t.student_id = s.id
      ) b on true
     where s.archived_at is null and s.status = 'active'
       and s.admission_date <= current_date - 7
       and coalesce(b.balance, 0) < coalesce(v_threshold, 10)
     order by coalesce(b.balance, 0), s.full_name
     limit greatest(1, least(coalesce(p_limit, 200), 1000));
end $$;
revoke execute on function public.low_points_students(int) from public, anon;
grant execute on function public.low_points_students(int) to authenticated, service_role;

create or replace function public.low_points_alerts_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare v_count int; v_names text;
begin
  select count(*), string_agg(x.full_name || ' (' || x.balance || ')', ', ')
    into v_count, v_names
    from (select * from public.low_points_students(1000) limit 1000) x;
  if coalesce(v_count, 0) = 0 then return 0; end if;
  -- One alert per admin per day.
  insert into public.notifications (recipient_id, type, title, body, link)
  select p.id, 'low_points',
         v_count || ' student' || case when v_count = 1 then ' has' else 's have' end || ' low points',
         left('Needs attention: ' || v_names, 900),
         '/admin?focus=low-points'
    from public.profiles p
   where p.role = 'admin' and p.is_active
     and not exists (select 1 from public.notifications n
                      where n.recipient_id = p.id and n.type = 'low_points'
                        and n.created_at > now() - interval '20 hours');
  return v_count;
end $$;
revoke execute on function public.low_points_alerts_internal() from public, anon, authenticated;

-- Every day at 10:00 IST (04:30 UTC). Re-running this file replaces the schedule.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-low-points-daily';
    perform cron.schedule('briwon-low-points-daily', '30 4 * * *', 'select public.low_points_alerts_internal();');
  end if;
end $$;
