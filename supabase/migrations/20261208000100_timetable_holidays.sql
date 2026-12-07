-- =====================================================================
-- B. Timetable and class scheduling (extends class_sessions; additive)
--
-- Reuses: class_sessions (batch-wise timetable, start/end, location = room,
-- meeting_url, status scheduled/completed/cancelled), attendance (linked by
-- session_id), sessions_notify (cancel / reschedule notifications).
--
-- Adds:
--   * holidays                 academy-wide or one batch; no class on that day
--   * trainer_availability     weekly time windows a mentor is available
--   * class_sessions columns   cancel_reason, reschedule_reason, reminder_sent_at
--   * session_changes          history of every reschedule / cancel / restore
--   * conflict guard           a mentor or a room cannot be double-booked,
--                              and no class can be scheduled on a holiday
--   * generate_batch_sessions  now skips holidays and clashes (does not fail)
--   * session_reminders        in-app reminder ~1 hour before class (pg_cron)
--
-- Existing sessions are NOT changed. The guard runs only when a session is
-- created or when its time, mentor, room or status changes.
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Holidays
-- ---------------------------------------------------------------------
create table if not exists public.holidays (
  id           uuid primary key default gen_random_uuid(),
  holiday_date date not null,
  name         text not null check (length(trim(name)) between 2 and 120),
  batch_id     uuid references public.batches (id) on delete cascade,  -- null = whole academy
  notes        text check (notes is null or length(notes) <= 1000),
  created_by   uuid references public.profiles (id),
  created_at   timestamptz not null default now()
);
create unique index if not exists holidays_unique_idx on public.holidays (holiday_date, coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists holidays_date_idx on public.holidays (holiday_date);

alter table public.holidays enable row level security;
grant select, insert, update, delete on public.holidays to authenticated;
grant all on public.holidays to service_role;

drop policy if exists holidays_select on public.holidays;
create policy holidays_select on public.holidays for select to authenticated using (
  batch_id is null or (select public.is_admin())
  or batch_id = any ((select public.my_batch_ids())::uuid[])
  or batch_id = any ((select public.my_enrolled_batch_ids())::uuid[]));
drop policy if exists holidays_admin_write on public.holidays;
create policy holidays_admin_write on public.holidays for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.is_holiday(p_batch uuid, p_day date)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.holidays h
                 where h.holiday_date = p_day and (h.batch_id is null or h.batch_id = p_batch));
$$;
grant execute on function public.is_holiday(uuid, date) to authenticated;

-- ---------------------------------------------------------------------
-- Trainer (mentor) weekly availability
-- ---------------------------------------------------------------------
create table if not exists public.trainer_availability (
  id          uuid primary key default gen_random_uuid(),
  trainer_id  uuid not null references public.trainers (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),  -- 0 = Sunday (same as batches.schedule_days)
  start_time  time not null,
  end_time    time not null,
  note        text check (note is null or length(note) <= 200),
  created_at  timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists trainer_availability_trainer_idx on public.trainer_availability (trainer_id, weekday);

alter table public.trainer_availability enable row level security;
grant select, insert, update, delete on public.trainer_availability to authenticated;
grant all on public.trainer_availability to service_role;

drop policy if exists trainer_availability_select on public.trainer_availability;
create policy trainer_availability_select on public.trainer_availability for select to authenticated using (
  (select public.is_staff()));
drop policy if exists trainer_availability_write on public.trainer_availability;
create policy trainer_availability_write on public.trainer_availability for all to authenticated
  using ((select public.is_admin()) or trainer_id = (select public.my_trainer_id()))
  with check ((select public.is_admin()) or trainer_id = (select public.my_trainer_id()));

-- Is the mentor available for this whole session? null = mentor has not set availability (unknown).
create or replace function public.trainer_available(p_trainer uuid, p_start timestamptz, p_end timestamptz)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz text := (select timezone from public.academy_settings where id = 1);
  ls timestamp := p_start at time zone v_tz;
  le timestamp := p_end at time zone v_tz;
begin
  if p_trainer is null or not exists (select 1 from public.trainer_availability where trainer_id = p_trainer) then
    return null;
  end if;
  return exists (select 1 from public.trainer_availability a
                 where a.trainer_id = p_trainer and a.weekday = extract(dow from ls)::int
                   and a.start_time <= ls::time and a.end_time >= le::time and ls::date = le::date);
end $$;
grant execute on function public.trainer_available(uuid, timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- Session columns + change history
-- ---------------------------------------------------------------------
alter table public.class_sessions add column if not exists cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 500);
alter table public.class_sessions add column if not exists reschedule_reason text check (reschedule_reason is null or length(reschedule_reason) <= 500);
alter table public.class_sessions add column if not exists reminder_sent_at timestamptz;

create table if not exists public.session_changes (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.class_sessions (id) on delete cascade,
  change      text not null check (change in ('rescheduled', 'cancelled', 'restored', 'mentor_changed', 'room_changed')),
  old_starts_at timestamptz,
  new_starts_at timestamptz,
  old_ends_at   timestamptz,
  new_ends_at   timestamptz,
  details     jsonb not null default '{}',
  reason      text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index if not exists session_changes_session_idx on public.session_changes (session_id, changed_at desc);

alter table public.session_changes enable row level security;
grant select on public.session_changes to authenticated;
grant all on public.session_changes to service_role;
drop policy if exists session_changes_select on public.session_changes;
create policy session_changes_select on public.session_changes for select to authenticated using (
  exists (select 1 from public.class_sessions cs where cs.id = session_id
          and (public.can_manage_batch(cs.batch_id) or public.student_in_batch(public.my_student_id(), cs.batch_id))));

create or replace function public.session_changes_log()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    insert into public.session_changes (session_id, change, old_starts_at, old_ends_at, reason, changed_by)
    values (new.id, 'cancelled', old.starts_at, old.ends_at, new.cancel_reason, auth.uid());
  elsif old.status = 'cancelled' and new.status = 'scheduled' then
    insert into public.session_changes (session_id, change, new_starts_at, new_ends_at, changed_by)
    values (new.id, 'restored', new.starts_at, new.ends_at, auth.uid());
  end if;
  if new.starts_at <> old.starts_at or new.ends_at <> old.ends_at then
    insert into public.session_changes (session_id, change, old_starts_at, new_starts_at, old_ends_at, new_ends_at, reason, changed_by)
    values (new.id, 'rescheduled', old.starts_at, new.starts_at, old.ends_at, new.ends_at, new.reschedule_reason, auth.uid());
    new.reminder_sent_at := null;
  end if;
  if new.trainer_id is distinct from old.trainer_id then
    insert into public.session_changes (session_id, change, details, changed_by)
    values (new.id, 'mentor_changed', jsonb_build_object('from', old.trainer_id, 'to', new.trainer_id), auth.uid());
  end if;
  if coalesce(new.location, '') <> coalesce(old.location, '') then
    insert into public.session_changes (session_id, change, details, changed_by)
    values (new.id, 'room_changed', jsonb_build_object('from', old.location, 'to', new.location), auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists session_changes_trg on public.class_sessions;
create trigger session_changes_trg before update on public.class_sessions
  for each row execute function public.session_changes_log();

-- Session rows are now audit-logged too.
drop trigger if exists class_sessions_audit on public.class_sessions;
create trigger class_sessions_audit after insert or update or delete on public.class_sessions
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- Conflict guard: mentor double-booking, room double-booking, holidays
-- ---------------------------------------------------------------------
-- A room is "the same" when the trimmed, lower-case location matches. Locations
-- that say online / zoom / meet are not rooms and never clash.
create or replace function public.room_key(p text)
returns text language sql immutable as $$
  select case when p is null or btrim(p) = '' or lower(p) ~ '(online|zoom|google meet|teams|virtual)' then null
              else lower(regexp_replace(btrim(p), '\s+', ' ', 'g')) end;
$$;

create or replace function public.session_conflicts(p_session uuid, p_batch uuid, p_trainer uuid, p_location text,
                                                    p_start timestamptz, p_end timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz text := (select timezone from public.academy_settings where id = 1);
  v_out jsonb := '[]'::jsonb;
  r record;
begin
  if not (public.is_service_call() or public.is_admin() or public.trainer_teaches_batch(p_batch)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  for r in select h.name from public.holidays h
           where h.holiday_date = (p_start at time zone v_tz)::date and (h.batch_id is null or h.batch_id = p_batch) loop
    v_out := v_out || jsonb_build_object('kind', 'holiday', 'label', r.name);
  end loop;
  if p_trainer is not null then
    for r in select cs.id, cs.title, cs.starts_at, b.code from public.class_sessions cs join public.batches b on b.id = cs.batch_id
             where cs.trainer_id = p_trainer and cs.status <> 'cancelled' and cs.id is distinct from p_session
               and cs.starts_at < p_end and cs.ends_at > p_start loop
      v_out := v_out || jsonb_build_object('kind', 'mentor', 'label', r.code || ' · ' || r.title, 'starts_at', r.starts_at);
    end loop;
  end if;
  if public.room_key(p_location) is not null then
    for r in select cs.id, cs.title, cs.starts_at, b.code from public.class_sessions cs join public.batches b on b.id = cs.batch_id
             where public.room_key(cs.location) = public.room_key(p_location) and cs.status <> 'cancelled'
               and cs.id is distinct from p_session and cs.starts_at < p_end and cs.ends_at > p_start loop
      v_out := v_out || jsonb_build_object('kind', 'room', 'label', r.code || ' · ' || r.title, 'starts_at', r.starts_at);
    end loop;
  end if;
  return v_out;
end $$;
grant execute on function public.session_conflicts(uuid, uuid, uuid, text, timestamptz, timestamptz) to authenticated;

create or replace function public.class_sessions_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_conf jsonb;
  v_first jsonb;
begin
  if new.status = 'cancelled' then return new; end if;
  if tg_op = 'UPDATE' and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and new.trainer_id is not distinct from old.trainer_id
     and coalesce(new.location, '') = coalesce(old.location, '')
     and not (old.status = 'cancelled' and new.status = 'scheduled') then
    return new;  -- nothing that can clash changed (marking completed etc.)
  end if;
  if new.status = 'completed' then return new; end if;
  v_conf := public.session_conflicts(new.id, new.batch_id, new.trainer_id, new.location, new.starts_at, new.ends_at);
  if jsonb_array_length(v_conf) > 0 then
    v_first := v_conf -> 0;
    if v_first ->> 'kind' = 'holiday' then
      raise exception 'That day is a holiday (%). Pick another date.', v_first ->> 'label' using errcode = 'P0001';
    elsif v_first ->> 'kind' = 'mentor' then
      raise exception 'The mentor already has a class at that time (%).', v_first ->> 'label' using errcode = 'P0001';
    else
      raise exception 'That room is already booked at that time (%).', v_first ->> 'label' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists class_sessions_guard_trg on public.class_sessions;
create trigger class_sessions_guard_trg before insert or update on public.class_sessions
  for each row execute function public.class_sessions_guard();

-- Generate sessions from the weekly schedule: skip holidays and clashes instead of failing.
create or replace function public.generate_batch_sessions(p_batch uuid, p_from date default null, p_to date default null)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.batches;
  v_tz text := (select timezone from public.academy_settings where id = 1);
  v_trainer uuid;
  d date;
  v_start timestamptz;
  v_end timestamptz;
  v_count int := 0;
begin
  perform public.assert_admin();
  select * into b from public.batches where id = p_batch;
  select trainer_id into v_trainer from public.batch_trainers where batch_id = b.id order by is_primary desc limit 1;
  for d in select generate_series(coalesce(p_from, b.start_date), coalesce(p_to, b.end_date), interval '1 day')::date loop
    if extract(dow from d)::int = any (b.schedule_days) and not exists (
      select 1 from public.class_sessions where batch_id = b.id and (starts_at at time zone v_tz)::date = d) then
      v_start := (d + b.class_start_time) at time zone v_tz;
      v_end := (d + b.class_end_time) at time zone v_tz;
      if jsonb_array_length(public.session_conflicts(null, b.id, v_trainer, b.location, v_start, v_end)) = 0 then
        insert into public.class_sessions (batch_id, trainer_id, title, starts_at, ends_at, location)
        values (b.id, v_trainer, b.name || ' class', v_start, v_end, b.location);
        v_count := v_count + 1;
      end if;
    end if;
  end loop;
  return v_count;
end $$;

-- Admin: cancel every scheduled class on a holiday (explicit, never automatic).
create or replace function public.cancel_sessions_for_holiday(p_holiday uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  h public.holidays;
  v_tz text := (select timezone from public.academy_settings where id = 1);
  v_count int;
begin
  perform public.assert_admin();
  select * into h from public.holidays where id = p_holiday;
  if h.id is null then raise exception 'Holiday not found' using errcode = 'P0001'; end if;
  update public.class_sessions set status = 'cancelled', cancel_reason = 'Holiday: ' || h.name
   where status = 'scheduled' and (starts_at at time zone v_tz)::date = h.holiday_date
     and (h.batch_id is null or batch_id = h.batch_id);
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.cancel_sessions_for_holiday(uuid) from public, anon;
grant execute on function public.cancel_sessions_for_holiday(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Session reminders (in-app), deduplicated by reminder_sent_at
-- ---------------------------------------------------------------------
create or replace function public.session_reminders_internal(p_minutes int default 60)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := (select timezone from public.academy_settings where id = 1);
  r record;
  v_count int := 0;
begin
  for r in
    update public.class_sessions cs set reminder_sent_at = now()
     where cs.status = 'scheduled' and cs.reminder_sent_at is null
       and cs.starts_at > now() and cs.starts_at <= now() + make_interval(mins => p_minutes)
    returning cs.id, cs.batch_id, cs.trainer_id, cs.title, cs.starts_at, cs.location, cs.meeting_url
  loop
    perform public.notify_batch_students(r.batch_id, 'session_reminder', 'Class soon: ' || r.title,
      'Starts ' || to_char(r.starts_at at time zone v_tz, 'HH24:MI') || coalesce(' · ' || r.location, '') ||
      case when r.meeting_url is not null then ' · online link on your timetable' else '' end, '/student/timetable');
    perform public.notify((select profile_id from public.trainers where id = r.trainer_id), 'session_reminder',
      'Class soon: ' || r.title, 'Starts ' || to_char(r.starts_at at time zone v_tz, 'HH24:MI'), '/academics/sessions/' || r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke execute on function public.session_reminders_internal(int) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-session-reminders';
    perform cron.schedule('briwon-session-reminders', '*/15 * * * *', 'select public.session_reminders_internal(60);');
  end if;
end $$;

-- Rollback (manual): drop trigger class_sessions_guard_trg, session_changes_trg, class_sessions_audit on public.class_sessions;
-- drop table public.session_changes, public.trainer_availability, public.holidays; select cron.unschedule('briwon-session-reminders');
-- and re-create generate_batch_sessions from 20261127000200_functions_triggers.sql.
