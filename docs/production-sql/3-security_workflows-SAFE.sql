-- =====================================================================
-- Briwon Academy · step1-SAFE · M. Security monitoring + J. Workflow automation
--
-- WHAT IT DOES: only ADDS 5 new tables (security_events, app_error_logs,
-- workflow_rules, workflow_runs, workflow_deliveries), their security rules
-- (RLS), admin-only functions, and pg_cron jobs:
--   * briwon-workflows       every 15 min, runs enabled workflows
--   * briwon-trim-monitoring weekly, deletes monitoring logs older than 180 days
-- The old 'briwon-session-reminders' job is replaced by the "Class reminder"
-- workflow (same reminder, now with on/off switch and run logs).
-- Only "Class reminder" starts ON. Every other workflow starts OFF until an
-- admin switches it on. All workflows send IN-APP notifications only:
-- no email, SMS or WhatsApp is sent.
-- It does NOT change or delete any existing data.
-- Runs in ONE transaction: if anything fails, nothing is changed. Safe to run twice.
--
-- Needs the earlier step1-SAFE files (timetable/helpdesk/notices, online exams)
-- to have been run first.
--
-- HOW: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Then run step2-check-READONLY.sql and send me the result.
-- =====================================================================
begin;
-- =====================================================================
-- M. Security monitoring (new tables + admin-only read functions; additive)
--
--   security_events   sign-in success / failure, sign-out, inactive account,
--                     device blocked, suspicious activity (many failures)
--   app_error_logs    server-side application errors (sanitised text only)
--   job_health()      pg_cron job runs (last status, failures in 7 days)
--   user sessions     admin can list a person's sessions and end them all
--
-- Never stored: passwords, tokens, keys, raw IP addresses or the typed login
-- name. IPs and unknown login names are stored as salted SHA-256 hashes, so
-- repeated failures can be grouped without keeping the value.
-- Writes only through log_security_event() / log_app_error(), which only the
-- server (service role) can call. Admins read; nobody edits or deletes.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.security_events (
  id            bigint generated always as identity primary key,
  event_type    text not null check (event_type in ('login_success', 'login_failed', 'logout', 'login_inactive', 'device_blocked',
                                                    'suspicious_activity', 'sessions_revoked', 'password_changed', 'mfa_failed')),
  severity      text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  profile_id    uuid references public.profiles (id) on delete set null,
  login_hash    text,   -- salted hash of the typed login when it matched no account
  ip_hash       text,
  user_agent    text check (user_agent is null or length(user_agent) <= 200),
  details       jsonb not null default '{}',
  created_at    timestamptz not null default now()
);
create index if not exists security_events_created_idx on public.security_events (created_at desc);
create index if not exists security_events_profile_idx on public.security_events (profile_id, created_at desc);
create index if not exists security_events_failed_idx on public.security_events (event_type, created_at desc) where event_type = 'login_failed';

create table if not exists public.app_error_logs (
  id          bigint generated always as identity primary key,
  source      text not null check (length(source) <= 100),
  message     text not null check (length(message) <= 1000),
  code        text check (code is null or length(code) <= 40),
  path        text check (path is null or length(path) <= 300),
  profile_id  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists app_error_logs_created_idx on public.app_error_logs (created_at desc);

alter table public.security_events enable row level security;
alter table public.app_error_logs enable row level security;
grant select on public.security_events, public.app_error_logs to authenticated;
grant all on public.security_events, public.app_error_logs to service_role;

drop policy if exists security_events_select on public.security_events;
create policy security_events_select on public.security_events for select to authenticated using (
  (select public.is_admin()) or (profile_id = (select auth.uid()) and event_type in ('login_success', 'login_failed', 'logout', 'device_blocked', 'sessions_revoked', 'password_changed')));
drop policy if exists app_error_logs_select on public.app_error_logs;
create policy app_error_logs_select on public.app_error_logs for select to authenticated using ((select public.is_admin()));

-- Text scrubber: removes things that look like secrets or personal data before storing.
create or replace function public.scrub_text(p text)
returns text language sql immutable as $$
  select left(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
      'sb_(secret|publishable)_[A-Za-z0-9_-]+', '[key]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
      'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*', '[token]', 'g'),
      '(sb_secret|sb_publishable|sk|pk|api[_-]?key|password|passwd|secret|token)[=:\s"]+[^\s",}]+', '\1=[hidden]', 'gi'),
      '\+?\d[\d\s-]{8,}\d', '[number]', 'g'),
    1000);
$$;

-- Server-only writer. Detects bursts of failed sign-ins and raises one alert per hour.
create or replace function public.log_security_event(p_event text, p_profile uuid default null, p_login_hash text default null,
  p_ip_hash text default null, p_user_agent text default null, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_fail_account int := 0;
  v_fail_ip int := 0;
begin
  if not public.is_service_call() then raise exception 'Not allowed' using errcode = '42501'; end if;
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

create or replace function public.log_app_error(p_source text, p_message text, p_code text default null, p_path text default null, p_profile uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_service_call() then raise exception 'Not allowed' using errcode = '42501'; end if;
  -- at most 200 rows a minute, so an error loop cannot fill the table
  if (select count(*) from public.app_error_logs where created_at > now() - interval '1 minute') >= 200 then return; end if;
  insert into public.app_error_logs (source, message, code, path, profile_id)
  values (left(p_source, 100), public.scrub_text(p_message), left(p_code, 40), left(split_part(coalesce(p_path, ''), '?', 1), 300), p_profile);
end $$;
revoke execute on function public.log_app_error(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.log_app_error(text, text, text, text, uuid) to service_role;

-- Email → profile id, for logging failed sign-ins against the right account (server only).
create or replace function public.profile_id_for_email(p_email text)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.profiles where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.profile_id_for_email(text) from public, anon, authenticated;
grant execute on function public.profile_id_for_email(text) to service_role;

-- ---------------------------------------------------------------------
-- Background job health (pg_cron)
-- ---------------------------------------------------------------------
create or replace function public.job_health()
returns table (jobname text, schedule text, active boolean, last_status text, last_start timestamptz, last_message text, failures_7d int, runs_7d int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then return; end if;
  return query execute $q$
    select j.jobname::text, j.schedule::text, j.active,
           last.status::text, last.start_time, left(public.scrub_text(last.return_message), 300),
           (select count(*)::int from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '7 days'),
           (select count(*)::int from cron.job_run_details d where d.jobid = j.jobid and d.start_time > now() - interval '7 days')
    from cron.job j
    left join lateral (select d.status, d.start_time, d.return_message from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) last on true
    where j.jobname like 'briwon-%'
    order by j.jobname $q$;
end $$;
revoke execute on function public.job_health() from public, anon;
grant execute on function public.job_health() to authenticated;

-- ---------------------------------------------------------------------
-- Session management (admin): list and end a person's sign-in sessions
-- ---------------------------------------------------------------------
create or replace function public.admin_user_sessions(p_profile uuid)
returns table (session_id uuid, created_at timestamptz, updated_at timestamptz, user_agent text, aal text)
language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query select s.id, s.created_at, s.updated_at, left(s.user_agent, 200), s.aal::text
    from auth.sessions s where s.user_id = p_profile order by s.updated_at desc nulls last;
end $$;
revoke execute on function public.admin_user_sessions(uuid) from public, anon;
grant execute on function public.admin_user_sessions(uuid) to authenticated;

-- Ends every session of a person: refresh tokens stop working at once; an already
-- issued access token expires on its own within the JWT lifetime (default 1 hour).
create or replace function public.admin_end_user_sessions(p_profile uuid)
returns int language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare v int;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_profile = auth.uid() then raise exception 'Use "Sign out everywhere" on your own Account page.' using errcode = 'P0001'; end if;
  delete from auth.sessions where user_id = p_profile;
  get diagnostics v = row_count;
  insert into public.security_events (event_type, severity, profile_id, details)
  values ('sessions_revoked', 'warning', p_profile, jsonb_build_object('by', auth.uid(), 'sessions', v));
  perform public.log_action('sessions_revoked', 'profiles', p_profile::text, jsonb_build_object('sessions', v));
  return v;
end $$;
revoke execute on function public.admin_end_user_sessions(uuid) from public, anon;
grant execute on function public.admin_end_user_sessions(uuid) to authenticated;

-- Old monitoring rows are trimmed after 180 days (security) / 90 days (errors), weekly.
create or replace function public.trim_monitoring_logs_internal()
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.security_events where created_at < now() - interval '180 days';
  delete from public.app_error_logs where created_at < now() - interval '90 days';
$$;
revoke execute on function public.trim_monitoring_logs_internal() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-trim-monitoring';
    perform cron.schedule('briwon-trim-monitoring', '15 2 * * 0', 'select public.trim_monitoring_logs_internal();');
  end if;
end $$;

-- Rollback (manual): drop table public.security_events, public.app_error_logs; drop the functions above;
-- select cron.unschedule('briwon-trim-monitoring');

-- =====================================================================
-- J. Workflow automation (new tables + one runner; additive)
--
--   workflow_rules       8 configurable workflows, each OFF/ON (admin), with
--                        parameters, interval and in-app channel
--   workflow_runs        execution log: started, finished, status, items, error, attempt
--   workflow_deliveries  duplicate prevention: one row per (workflow, target), so the
--                        same reminder is never sent twice for the same thing
--
-- run_due_workflows() (pg_cron every 15 min) runs each enabled workflow when
-- its interval has passed. A failure is caught per workflow, logged, retried
-- on the next ticks with back-off (max 3 tries), then admins are alerted.
-- Channel: in-app notifications only. Email / WhatsApp / SMS are NOT sent:
-- they stay disabled until a provider is configured and approved.
--
-- All workflows ship DISABLED, except "attendance_reminder", which takes over
-- the class reminders added with the timetable (same behaviour, now switchable).
-- Safe to run more than once (existing settings are kept).
-- =====================================================================

create table if not exists public.workflow_rules (
  key               text primary key,
  name              text not null,
  description       text not null,
  enabled           boolean not null default false,
  interval_minutes  int not null default 1440 check (interval_minutes between 15 and 10080),
  params            jsonb not null default '{}',
  channel           text not null default 'in_app' check (channel in ('in_app')),
  max_retries       int not null default 3 check (max_retries between 0 and 10),
  last_run_at       timestamptz,
  last_status       text check (last_status in ('success', 'failed')),
  consecutive_failures int not null default 0,
  updated_by        uuid references public.profiles (id),
  updated_at        timestamptz not null default now()
);

create table if not exists public.workflow_runs (
  id            bigint generated always as identity primary key,
  rule_key      text not null references public.workflow_rules (key) on delete cascade,
  trigger       text not null default 'schedule' check (trigger in ('schedule', 'manual', 'retry')),
  attempt       int not null default 1,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  status        text not null default 'running' check (status in ('running', 'success', 'failed')),
  items         int not null default 0,
  error         text,
  started_by    uuid
);
create index if not exists workflow_runs_rule_idx on public.workflow_runs (rule_key, started_at desc);

create table if not exists public.workflow_deliveries (
  rule_key    text not null references public.workflow_rules (key) on delete cascade,
  target_key  text not null,
  created_at  timestamptz not null default now(),
  primary key (rule_key, target_key)
);

alter table public.workflow_rules enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.workflow_deliveries enable row level security;
grant select, update on public.workflow_rules to authenticated;
grant select on public.workflow_runs to authenticated;
grant all on public.workflow_rules, public.workflow_runs, public.workflow_deliveries to service_role;

drop policy if exists workflow_rules_admin on public.workflow_rules;
create policy workflow_rules_admin on public.workflow_rules for select to authenticated using ((select public.is_admin()));
drop policy if exists workflow_rules_admin_update on public.workflow_rules;
create policy workflow_rules_admin_update on public.workflow_rules for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists workflow_runs_admin on public.workflow_runs;
create policy workflow_runs_admin on public.workflow_runs for select to authenticated using ((select public.is_admin()));

drop trigger if exists workflow_rules_audit on public.workflow_rules;
create trigger workflow_rules_audit after update on public.workflow_rules for each row execute function public.audit_trigger();

-- Admins may change only the switch, interval and parameters (not the key, channel or run state).
create or replace function public.workflow_rules_guard()
returns trigger language plpgsql as $$
begin
  if not public.is_service_call() and coalesce(current_setting('briwon.workflow_internal', true), '') <> '1' and (new.key <> old.key or new.channel <> old.channel or new.last_run_at is distinct from old.last_run_at
     or new.last_status is distinct from old.last_status or new.consecutive_failures <> old.consecutive_failures) then
    raise exception 'Only the switch, interval and settings can be changed.' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.enabled and not old.enabled then new.consecutive_failures := 0; end if;
  return new;
end $$;
drop trigger if exists workflow_rules_guard_trg on public.workflow_rules;
create trigger workflow_rules_guard_trg before update on public.workflow_rules for each row execute function public.workflow_rules_guard();

insert into public.workflow_rules (key, name, description, enabled, interval_minutes, params) values
  ('admission_status', 'Admission follow-up', 'Reminds admins about join requests still waiting for a decision.', false, 1440, '{"hours_waiting": 24}'),
  ('assignment_deadline', 'Assignment deadline reminder', 'Reminds students who have not submitted before a published assignment is due.', false, 60, '{"hours_before": 24}'),
  ('attendance_reminder', 'Class reminder', 'Reminds the batch and the mentor shortly before each scheduled class.', true, 15, '{"minutes_before": 60}'),
  ('pending_reviews', 'Pending reviews', 'Reminds mentors about submissions waiting for review.', false, 1440, '{"days_waiting": 2}'),
  ('fee_due', 'Fee due reminder', 'Reminds students about unpaid fees or installments that are due soon or overdue. Amounts come only from fee records.', false, 1440, '{"days_before": 3}'),
  ('certificate_eligibility', 'Certificate eligibility', 'Tells admins when a student meets every certificate rule and has no certificate yet.', false, 10080, '{}'),
  ('internship_weekly_report', 'Internship weekly report', 'Reminds interns who have not submitted a report in the last 7 days.', false, 10080, '{}'),
  ('support_ticket_update', 'Support ticket follow-up', 'Reminds requesters about tickets waiting for their reply, and admins about unassigned tickets.', false, 1440, '{"days_waiting": 3, "hours_unassigned": 24}')
on conflict (key) do nothing;

-- Records a delivery once; returns true only the first time (duplicate prevention).
create or replace function public.workflow_once(p_rule text, p_target text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.workflow_deliveries (rule_key, target_key) values (p_rule, p_target);
  return true;
exception when unique_violation then
  return false;
end $$;
revoke execute on function public.workflow_once(text, text) from public, anon, authenticated;

-- One workflow. Returns the number of notifications created. Raises on error.
create or replace function public.workflow_execute(p_key text)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  w public.workflow_rules;
  v_tz text := (select timezone from public.academy_settings where id = 1);
  v int := 0;
  r record;
  v_claims text;
begin
  select * into w from public.workflow_rules where key = p_key;
  case p_key
  when 'attendance_reminder' then
    v := public.session_reminders_internal(coalesce((w.params ->> 'minutes_before')::int, 60));

  when 'admission_status' then
    for r in select id, full_name, created_at from public.access_requests
             where status = 'pending' and created_at < now() - make_interval(hours => coalesce((w.params ->> 'hours_waiting')::int, 24)) loop
      if public.workflow_once(p_key, r.id::text || ':' || to_char(now() at time zone v_tz, 'YYYY-MM-DD')) then
        insert into public.notifications (recipient_id, type, title, body, link)
        select p.id, 'workflow', 'Join request waiting: ' || r.full_name, 'Waiting since ' || to_char(r.created_at at time zone v_tz, 'DD Mon HH24:MI'), '/admin/users/requests'
        from public.profiles p where p.role = 'admin' and p.is_active;
        v := v + 1;
      end if;
    end loop;

  when 'assignment_deadline' then
    for r in select a.id, a.title, a.deadline, s.profile_id, s.id as student_id from public.assignments a
             join public.enrollments e on e.batch_id = a.batch_id and e.status = 'active'
             join public.students s on s.id = e.student_id and s.profile_id is not null
             where a.status = 'published' and a.deadline between now() and now() + make_interval(hours => coalesce((w.params ->> 'hours_before')::int, 24))
               and not exists (select 1 from public.submissions sb where sb.assignment_id = a.id and sb.student_id = s.id)
               -- the older daily alert may already have reminded them
               and not exists (select 1 from public.notifications n where n.recipient_id = s.profile_id and n.type = 'deadline_reminder'
                               and n.link = '/student/assignments/' || a.id and n.created_at > now() - interval '2 days') loop
      if public.workflow_once(p_key, r.id::text || ':' || r.student_id::text) then
        perform public.notify(r.profile_id, 'deadline_reminder', 'Due soon: ' || r.title,
          'Due ' || to_char(r.deadline at time zone v_tz, 'DD Mon HH24:MI'), '/student/assignments/' || r.id);
        v := v + 1;
      end if;
    end loop;

  when 'pending_reviews' then
    for r in select t.profile_id, count(*) as n from public.submissions sb
             join public.assignments a on a.id = sb.assignment_id
             join public.batch_trainers bt on bt.batch_id = a.batch_id
             join public.trainers t on t.id = bt.trainer_id and t.profile_id is not null
             where sb.status = 'submitted' and sb.submitted_at < now() - make_interval(days => coalesce((w.params ->> 'days_waiting')::int, 2))
             group by t.profile_id loop
      if public.workflow_once(p_key, r.profile_id::text || ':' || to_char(now() at time zone v_tz, 'YYYY-MM-DD')) then
        perform public.notify(r.profile_id, 'workflow', r.n || ' submission(s) waiting for review', null, '/academics/assignments');
        v := v + 1;
      end if;
    end loop;

  when 'fee_due' then
    -- Installments: unpaid part of each installment, paying the oldest first (same rule as the fees page).
    for r in select i.id, i.due_date, s.profile_id from public.fee_installments i
             join public.fees f on f.id = i.fee_id join public.students s on s.id = f.student_id and s.profile_id is not null
             where i.due_date <= (now() at time zone v_tz)::date + coalesce((w.params ->> 'days_before')::int, 3)
               and (select coalesce(sum(i2.amount), 0) from public.fee_installments i2 where i2.fee_id = i.fee_id and (i2.due_date, i2.position) <= (i.due_date, i.position))
                   > f.amount_paid + f.waived_amount loop
      if public.workflow_once(p_key, 'inst:' || r.id::text || ':' || to_char(now() at time zone v_tz, 'IYYY-IW')) then
        perform public.notify(r.profile_id, 'fee_reminder', case when r.due_date < (now() at time zone v_tz)::date then 'Fee installment overdue' else 'Fee installment due soon' end,
          'Due ' || to_char(r.due_date, 'DD Mon YYYY') || '. See My fees for the amount.', '/student/fees');
        v := v + 1;
      end if;
    end loop;
    -- Fees without an installment plan: single due date.
    for r in select f.id, f.due_date, s.profile_id from public.fees f join public.students s on s.id = f.student_id and s.profile_id is not null
             where f.due_date is not null and f.due_date <= (now() at time zone v_tz)::date + coalesce((w.params ->> 'days_before')::int, 3)
               and f.total_amount - f.waived_amount - f.amount_paid > 0
               and not exists (select 1 from public.fee_installments i where i.fee_id = f.id) loop
      if public.workflow_once(p_key, 'fee:' || r.id::text || ':' || to_char(now() at time zone v_tz, 'IYYY-IW')) then
        perform public.notify(r.profile_id, 'fee_reminder', case when r.due_date < (now() at time zone v_tz)::date then 'Fee overdue' else 'Fee due soon' end,
          'Due ' || to_char(r.due_date, 'DD Mon YYYY') || '. See My fees for the amount.', '/student/fees');
        v := v + 1;
      end if;
    end loop;

  when 'certificate_eligibility' then
    -- certificate_eligibility() (read-only) only answers admins / mentors / the student. A scheduled run has no
    -- signed-in user, so for this read it acts as the first active admin, then restores the previous identity.
    v_claims := current_setting('request.jwt.claims', true);
    if not public.is_admin() then
      perform set_config('request.jwt.claims', jsonb_build_object('sub', (select id from public.profiles where role = 'admin' and is_active order by created_at limit 1), 'role', 'authenticated')::text, true);
    end if;
    for r in select e.id, s.full_name from public.enrollments e join public.students s on s.id = e.student_id
             where e.status in ('active', 'completed') and not exists (select 1 from public.certificates c where c.enrollment_id = e.id) loop
      if coalesce((public.certificate_eligibility(r.id) ->> 'eligible')::boolean, false) and public.workflow_once(p_key, r.id::text) then
        insert into public.notifications (recipient_id, type, title, body, link)
        select p.id, 'workflow', 'Eligible for certificate: ' || r.full_name, 'All certificate rules are met.', '/admin/certificates'
        from public.profiles p where p.role = 'admin' and p.is_active;
        v := v + 1;
      end if;
    end loop;
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);

  when 'internship_weekly_report' then
    for r in select i.id, s.profile_id from public.internships i join public.students s on s.id = i.student_id and s.profile_id is not null
             where i.status = 'ongoing'
               and not exists (select 1 from public.internship_reports ir where ir.internship_id = i.id and ir.submitted_at > now() - interval '7 days') loop
      if public.workflow_once(p_key, r.id::text || ':' || to_char(now() at time zone v_tz, 'IYYY-IW')) then
        perform public.notify(r.profile_id, 'workflow', 'Weekly internship report due', 'Please submit this week''s report.', '/student/internship');
        v := v + 1;
      end if;
    end loop;

  when 'support_ticket_update' then
    for r in select id, ticket_no, requester_id from public.support_tickets
             where status = 'waiting_on_requester' and last_activity_at < now() - make_interval(days => coalesce((w.params ->> 'days_waiting')::int, 3)) loop
      if public.workflow_once(p_key, 'wait:' || r.id::text || ':' || to_char(now() at time zone v_tz, 'IYYY-IW')) then
        perform public.notify(r.requester_id, 'support_ticket', 'Your reply is needed on ' || r.ticket_no, null, '/support/' || r.id);
        v := v + 1;
      end if;
    end loop;
    for r in select id, ticket_no from public.support_tickets
             where status = 'open' and assigned_to is null and created_at < now() - make_interval(hours => coalesce((w.params ->> 'hours_unassigned')::int, 24)) loop
      if public.workflow_once(p_key, 'unassigned:' || r.id::text || ':' || to_char(now() at time zone v_tz, 'YYYY-MM-DD')) then
        insert into public.notifications (recipient_id, type, title, body, link)
        select p.id, 'support_ticket', 'Ticket not assigned: ' || r.ticket_no, null, '/support/' || r.id
        from public.profiles p where p.role = 'admin' and p.is_active;
        v := v + 1;
      end if;
    end loop;
  else
    raise exception 'Unknown workflow %', p_key;
  end case;
  return v;
end $$;
revoke execute on function public.workflow_execute(text) from public, anon, authenticated;

-- Run one workflow with logging; errors are caught, logged and counted for retry.
create or replace function public.workflow_run(p_key text, p_trigger text default 'schedule')
returns public.workflow_runs language plpgsql security definer set search_path = public, pg_temp as $$
declare
  w public.workflow_rules;
  run public.workflow_runs;
  v int;
  v_err text;
begin
  select * into w from public.workflow_rules where key = p_key for update skip locked;
  if w.key is null then raise exception 'Workflow is busy or unknown.' using errcode = 'P0001'; end if;
  insert into public.workflow_runs (rule_key, trigger, attempt, started_by)
  values (p_key, p_trigger, w.consecutive_failures + 1, auth.uid()) returning * into run;
  begin
    v := public.workflow_execute(p_key);
    update public.workflow_runs set status = 'success', finished_at = clock_timestamp(), items = v where id = run.id returning * into run;
    perform set_config('briwon.workflow_internal', '1', true);
    update public.workflow_rules set last_run_at = now(), last_status = 'success', consecutive_failures = 0 where key = p_key;
    perform set_config('briwon.workflow_internal', '', true);
  exception when others then
    get stacked diagnostics v_err = message_text;
    update public.workflow_runs set status = 'failed', finished_at = clock_timestamp(), error = left(public.scrub_text(v_err), 500) where id = run.id returning * into run;
    perform set_config('briwon.workflow_internal', '1', true);
    update public.workflow_rules set last_run_at = now(), last_status = 'failed', consecutive_failures = consecutive_failures + 1 where key = p_key returning * into w;
    perform set_config('briwon.workflow_internal', '', true);
    if w.consecutive_failures = w.max_retries + 1 then
      insert into public.notifications (recipient_id, type, title, body, link)
      select p.id, 'security', 'Workflow failing: ' || w.name, left(public.scrub_text(v_err), 200), '/admin/workflows'
      from public.profiles p where p.role = 'admin' and p.is_active;
    end if;
  end;
  return run;
end $$;
revoke execute on function public.workflow_run(text, text) from public, anon, authenticated;

-- Scheduler: due = enabled and interval passed. Failed workflows retry with back-off
-- (15 min, 30 min, 60 min ...) until max_retries, then wait for the normal interval.
create or replace function public.run_due_workflows()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare w public.workflow_rules; n int := 0;
begin
  for w in select * from public.workflow_rules where enabled order by key loop
    if w.last_run_at is null
       or (w.last_status = 'failed' and w.consecutive_failures <= w.max_retries
           and now() >= w.last_run_at + make_interval(mins => 15 * power(2, w.consecutive_failures - 1)::int) - interval '1 minute')
       or now() >= w.last_run_at + make_interval(mins => w.interval_minutes) - interval '1 minute' then
      perform public.workflow_run(w.key, case when w.last_status = 'failed' then 'retry' else 'schedule' end);
      n := n + 1;
    end if;
  end loop;
  delete from public.workflow_runs where started_at < now() - interval '90 days';
  delete from public.workflow_deliveries where created_at < now() - interval '180 days';
  return n;
end $$;
revoke execute on function public.run_due_workflows() from public, anon, authenticated;

-- Admin "Run now".
create or replace function public.run_workflow_now(p_key text)
returns public.workflow_runs language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return public.workflow_run(p_key, 'manual');
end $$;
revoke execute on function public.run_workflow_now(text) from public, anon;
grant execute on function public.run_workflow_now(text) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- class reminders now run as the "attendance_reminder" workflow (switchable)
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-session-reminders';
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-workflows';
    perform cron.schedule('briwon-workflows', '*/15 * * * *', 'select public.run_due_workflows();');
  end if;
end $$;

-- Rollback (manual): select cron.unschedule('briwon-workflows'); re-schedule 'briwon-session-reminders' if wanted;
-- drop table public.workflow_deliveries, public.workflow_runs, public.workflow_rules; drop the functions above.

notify pgrst, 'reload schema';
commit;
