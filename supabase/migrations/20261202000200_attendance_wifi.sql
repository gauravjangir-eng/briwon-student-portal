-- =====================================================================
-- Attendance only on the academy WiFi (Airtel / Jio)
-- Additive only: no table is dropped, no existing row is changed.
--
-- A web page cannot read the WiFi name, so the check uses the public IP
-- address that a check-in request comes from. Everyone on the academy
-- router shares the router's public IPv4 address (or its IPv6 prefix).
--
-- 1. academy_networks: the academy's internet connections (admin only).
--    `network` is an inet: a single address (1.2.3.4) or a range
--    (1.2.3.0/24, 2401:4900:abcd:12::/64).
-- 2. academy_settings.checkin_network_mode:
--      off          GPS check only (how it worked before)
--      wifi         must be on an academy network; GPS is not needed
--      wifi_and_gps must be on an academy network AND inside the GPS radius
-- 3. student_check_in_verified(): the check-in used by the portal server.
--    The server reads the IP from the request and passes it in. Only the
--    service role may call it, so a student cannot send a fake IP.
--    The old student_check_in() still works while the mode is "off"; when
--    WiFi is required it refuses, because it has no trustworthy IP.
-- =====================================================================

-- 1. Networks -----------------------------------------------------------
create table if not exists public.academy_networks (
  id          uuid primary key default gen_random_uuid(),
  label       text not null check (length(trim(label)) between 2 and 80),
  provider    text not null default 'other' check (provider in ('airtel', 'jio', 'other')),
  network     inet not null unique,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.profiles (id) default auth.uid()
);

alter table public.academy_networks enable row level security;
drop policy if exists academy_networks_admin on public.academy_networks;
create policy academy_networks_admin on public.academy_networks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.academy_networks to authenticated;
grant all on public.academy_networks to service_role;

drop trigger if exists academy_networks_audit on public.academy_networks;
create trigger academy_networks_audit after insert or update or delete on public.academy_networks
  for each row execute function public.audit_trigger();

-- 2. Mode + audit columns -----------------------------------------------
alter table public.academy_settings
  add column if not exists checkin_network_mode text not null default 'off';
do $$ begin
  alter table public.academy_settings add constraint checkin_network_mode_valid
    check (checkin_network_mode in ('off', 'wifi', 'wifi_and_gps'));
exception when duplicate_object then null; end $$;

alter table public.check_in_attempts add column if not exists client_ip inet;
alter table public.attendance add column if not exists client_ip inet;

-- True when the address is inside one of the active academy networks.
create or replace function public.ip_on_academy_network(p_ip inet)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_ip is not null and exists (
    select 1 from public.academy_networks n
     where n.is_active and family(n.network) = family(p_ip) and p_ip <<= n.network);
$$;

-- Admin page helper: is this address on an academy network, and which one?
create or replace function public.academy_network_match(p_ip text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ip inet; v_label text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can check networks' using errcode = '42501';
  end if;
  begin v_ip := p_ip::inet; exception when others then return jsonb_build_object('valid', false, 'matched', false); end;
  select n.label into v_label from public.academy_networks n
   where n.is_active and family(n.network) = family(v_ip) and v_ip <<= n.network
   order by masklen(n.network) desc limit 1;
  return jsonb_build_object('valid', true, 'matched', v_label is not null, 'label', v_label);
end $$;

-- 3. Check-in -------------------------------------------------------------
-- Shared logic. p_ip is null when the caller could not supply a trusted IP.
create or replace function public.check_in_core(p_student uuid, p_user uuid, p_session uuid,
  p_lat double precision, p_lng double precision, p_accuracy double precision, p_ip inet)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.class_sessions;
  st public.academy_settings;
  v_now timestamptz := now();
  v_minutes int;
  v_distance double precision;
  v_status text;
  v_recent int;
  v_result text;
  v_need_wifi boolean;
  v_need_gps boolean;
begin
  if p_student is null then
    return jsonb_build_object('ok', false, 'code', 'not_student', 'message', 'Only students can check in.');
  end if;
  select * into s from public.class_sessions where id = p_session;
  if s.id is null or not public.student_in_batch(p_student, s.batch_id) then
    return jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Session not found for your batch.');
  end if;

  select count(*) into v_recent from public.check_in_attempts
   where student_id = p_student and session_id = p_session and attempted_at > v_now - interval '10 minutes';
  if v_recent >= 8 then
    return jsonb_build_object('ok', false, 'code', 'rate_limited', 'message', 'Too many attempts. Please wait a few minutes.');
  end if;

  select * into st from public.academy_settings where id = 1;
  v_minutes := floor(extract(epoch from (v_now - s.starts_at)) / 60)::int;
  v_need_wifi := st.checkin_network_mode in ('wifi', 'wifi_and_gps');
  v_need_gps := st.checkin_network_mode in ('off', 'wifi_and_gps');

  if exists (select 1 from public.attendance where session_id = p_session and student_id = p_student) then
    v_result := 'duplicate';
  elsif s.status <> 'scheduled' then
    v_result := 'session_closed';
  elsif v_now < s.starts_at - make_interval(mins => st.checkin_opens_before_min) then
    v_result := 'too_early';
  elsif v_now > s.ends_at then
    v_result := 'session_ended';
  elsif v_need_wifi and p_ip is null then
    v_result := 'network_unverified';
  elsif v_need_wifi and not exists (select 1 from public.academy_networks where is_active) then
    v_result := 'network_not_configured';
  elsif v_need_wifi and not public.ip_on_academy_network(p_ip) then
    v_result := 'not_on_network';
  elsif v_need_gps and (st.campus_latitude is null or st.campus_longitude is null) then
    v_result := 'location_not_configured';
  elsif v_need_gps and (p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180) then
    v_result := 'invalid_location';
  elsif v_need_gps and (p_accuracy is null or p_accuracy > st.max_gps_accuracy_m) then
    v_result := 'low_accuracy';
  else
    if v_need_gps then
      v_distance := public.haversine_m(st.campus_latitude, st.campus_longitude, p_lat, p_lng);
    end if;
    if v_need_gps and v_distance > st.campus_radius_m then
      v_result := 'outside_radius';
    else
      v_result := 'ok';
    end if;
  end if;

  insert into public.check_in_attempts (session_id, student_id, result, distance_m, accuracy_m, client_ip)
  values (p_session, p_student, v_result, round(v_distance::numeric, 1), p_accuracy, p_ip);

  if v_result <> 'ok' then
    return jsonb_build_object('ok', false, 'code', v_result, 'distance_m', round(v_distance::numeric, 0),
      'message', case v_result
        when 'duplicate' then 'You have already checked in for this session.'
        when 'session_closed' then 'This session is not open for check-in.'
        when 'too_early' then format('Check-in opens %s minutes before class.', st.checkin_opens_before_min)
        when 'session_ended' then 'This session has ended. Ask your trainer for a correction.'
        when 'network_unverified' then 'Check-in needs the academy WiFi check, which is not set up on the server yet. Please tell the academy office.'
        when 'network_not_configured' then 'The academy WiFi is not set up for check-in yet. Please tell the academy office.'
        when 'not_on_network' then 'Connect to the Briwon academy WiFi (Airtel or Jio) and try again. Mobile data does not count.'
        when 'location_not_configured' then 'Campus location is not configured yet. Please tell the academy office.'
        when 'invalid_location' then 'We could not read your location.'
        when 'low_accuracy' then format('Your GPS accuracy is too low (needs %s m or better). Move near a window and retry.', st.max_gps_accuracy_m)
        when 'outside_radius' then format('You are about %s m from the academy. Check-in is allowed within %s m.', round(v_distance::numeric, 0), st.campus_radius_m)
      end);
  end if;

  v_status := public.attendance_status_for(v_minutes, st.present_until_min, st.late_until_min);
  insert into public.attendance (session_id, student_id, status, source, check_in_at, latitude, longitude, accuracy_m, distance_m, client_ip, marked_by)
  values (p_session, p_student, v_status, 'check_in', v_now,
          case when v_need_gps then p_lat end, case when v_need_gps then p_lng end, case when v_need_gps then p_accuracy end,
          round(v_distance::numeric, 1), p_ip, p_user);

  return jsonb_build_object('ok', true, 'status', v_status, 'minutes_after_start', v_minutes,
                            'distance_m', round(v_distance::numeric, 0),
                            'message', format('Checked in: %s', initcap(v_status)));
end $$;

-- Called by a signed-in student directly. No trusted IP, so it only works while the mode is "off".
create or replace function public.student_check_in(p_session uuid, p_lat double precision, p_lng double precision, p_accuracy double precision)
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  select public.check_in_core(public.my_student_id(), auth.uid(), p_session, p_lat, p_lng, p_accuracy, null);
$$;

-- Called by the portal server with the service role, after it has checked the session cookie.
create or replace function public.student_check_in_verified(p_user uuid, p_session uuid,
  p_lat double precision, p_lng double precision, p_accuracy double precision, p_ip text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_student uuid; v_ip inet;
begin
  select s.id into v_student from public.students s
    join public.profiles p on p.id = s.profile_id and p.is_active and p.role = 'student'
   where s.profile_id = p_user and s.archived_at is null;
  begin v_ip := nullif(trim(p_ip), '')::inet; exception when others then v_ip := null; end;
  return public.check_in_core(v_student, p_user, p_session, p_lat, p_lng, p_accuracy, v_ip);
end $$;

revoke execute on function public.check_in_core(uuid, uuid, uuid, double precision, double precision, double precision, inet) from public, anon, authenticated;
revoke execute on function public.student_check_in_verified(uuid, uuid, double precision, double precision, double precision, text) from public, anon, authenticated;
grant execute on function public.student_check_in_verified(uuid, uuid, double precision, double precision, double precision, text) to service_role;
revoke execute on function public.ip_on_academy_network(inet) from public, anon, authenticated;
revoke execute on function public.academy_network_match(text) from public, anon;
grant execute on function public.academy_network_match(text) to authenticated;
revoke execute on function public.student_check_in(uuid, double precision, double precision, double precision) from public, anon;
grant execute on function public.student_check_in(uuid, double precision, double precision, double precision) to authenticated;
