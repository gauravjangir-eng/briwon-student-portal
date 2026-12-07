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
