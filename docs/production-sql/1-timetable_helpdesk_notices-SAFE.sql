-- =====================================================================
-- Briwon Academy · step1-SAFE · Timetable (B), Helpdesk (D), Notice board & Events (K)
--
-- WHAT IT DOES: only ADDS new tables, columns, functions, triggers, one private
-- storage bucket (support-files) and two pg_cron jobs (session reminders every
-- 15 min, scheduled notices every 10 min). It does NOT delete or change any
-- existing student, session, attendance, fee or announcement data.
--   * class_sessions gets 3 new empty columns (cancel_reason, reschedule_reason,
--     reminder_sent_at). Existing rows are untouched.
--   * announcements gets 2 columns: category (default 'general') and
--     notified_at (filled for notices already published, so nobody gets
--     old notices again).
--   * New rules apply only to NEW or CHANGED classes: no class on a holiday,
--     no mentor or room double-booking.
-- Runs in ONE transaction: if anything fails, nothing is changed.
-- Safe to run twice.
--
-- HOW: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Then run step2-check-READONLY.sql and send me the result.
-- =====================================================================
begin;

-- ===== 20261208000100_timetable_holidays.sql =====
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

-- ===== 20261208000200_helpdesk.sql =====
-- =====================================================================
-- D. Student support helpdesk (new tables; additive)
--
--   support_tickets          one ticket per issue, number TKT-YYYY-NNNN
--   support_ticket_messages  replies (+ optional attachment, + staff-only notes)
--   support_ticket_events    history: created, status, priority, assignment
--   bucket support-files     <ticket_id>/<file>, private
--
-- Who sees what (RLS):
--   * student / mentor raising a ticket: only their own tickets, never staff-only notes
--   * admin: all tickets
--   * mentor (staff): tickets assigned to them, plus Academic / Attendance tickets
--     from students they teach. Fees / Account tickets stay with admins unless assigned.
-- All status / priority / assignment changes go through update_support_ticket()
-- so the rules and history cannot be bypassed. Safe to run more than once.
-- =====================================================================

create table if not exists public.support_tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket_no       text unique,
  requester_id    uuid not null references public.profiles (id),
  requester_name  text,   -- snapshot, so mentors can see who asked without reading profiles
  requester_role  text,
  student_id      uuid references public.students (id),
  category        text not null check (category in ('academic', 'technical', 'attendance', 'fees', 'account', 'other')),
  priority        text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status          text not null default 'open' check (status in ('open', 'in_progress', 'waiting_on_requester', 'resolved', 'closed')),
  subject         text not null check (length(trim(subject)) between 5 and 150),
  description     text not null check (length(trim(description)) between 10 and 5000),
  assigned_to     uuid references public.profiles (id),
  assigned_name   text,
  resolution_note text check (resolution_note is null or length(resolution_note) <= 2000),
  resolved_at     timestamptz,
  closed_at       timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists support_tickets_requester_idx on public.support_tickets (requester_id, created_at desc);
create index if not exists support_tickets_assigned_idx on public.support_tickets (assigned_to, status);
create index if not exists support_tickets_status_idx on public.support_tickets (status, last_activity_at desc);

create table if not exists public.support_ticket_messages (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid not null references public.support_tickets (id) on delete cascade,
  author_id       uuid not null references public.profiles (id),
  author_name     text,
  author_role     text,
  body            text not null check (length(trim(body)) between 1 and 5000),
  is_internal     boolean not null default false,
  attachment_path text,
  attachment_name text,
  created_at      timestamptz not null default now()
);
create index if not exists support_ticket_messages_ticket_idx on public.support_ticket_messages (ticket_id, created_at);

create table if not exists public.support_ticket_events (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references public.support_tickets (id) on delete cascade,
  actor_id    uuid,
  event       text not null,
  from_value  text,
  to_value    text,
  created_at  timestamptz not null default now()
);
create index if not exists support_ticket_events_ticket_idx on public.support_ticket_events (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
alter table public.support_ticket_events enable row level security;
grant select, insert on public.support_tickets to authenticated;
grant select, insert on public.support_ticket_messages to authenticated;
grant select on public.support_ticket_events to authenticated;
grant all on public.support_tickets, public.support_ticket_messages, public.support_ticket_events to service_role;

-- Staff access rule in one place.
create or replace function public.staff_can_see_ticket(p_ticket uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_admin() or exists (
    select 1 from public.support_tickets t
    where t.id = p_ticket and public.my_trainer_id() is not null and (
      t.assigned_to = auth.uid()
      or (t.category in ('academic', 'attendance') and t.student_id is not null and public.trainer_teaches_student(t.student_id))));
$$;
create or replace function public.can_see_ticket(p_ticket uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.support_tickets where id = p_ticket and requester_id = auth.uid())
      or public.staff_can_see_ticket(p_ticket);
$$;
grant execute on function public.staff_can_see_ticket(uuid), public.can_see_ticket(uuid) to authenticated;

drop policy if exists support_tickets_select on public.support_tickets;
create policy support_tickets_select on public.support_tickets for select to authenticated using (
  requester_id = (select auth.uid()) or public.staff_can_see_ticket(id));
drop policy if exists support_tickets_insert on public.support_tickets;
create policy support_tickets_insert on public.support_tickets for insert to authenticated with check (
  requester_id = (select auth.uid()));
-- No update/delete policy: changes go through update_support_ticket(); admins never delete tickets.

drop policy if exists support_messages_select on public.support_ticket_messages;
create policy support_messages_select on public.support_ticket_messages for select to authenticated using (
  public.staff_can_see_ticket(ticket_id)
  or (not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = (select auth.uid()))));
drop policy if exists support_messages_insert on public.support_ticket_messages;
create policy support_messages_insert on public.support_ticket_messages for insert to authenticated with check (
  author_id = (select auth.uid()) and (
    public.staff_can_see_ticket(ticket_id)
    or (not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id
                                    and t.requester_id = (select auth.uid()) and t.status <> 'closed'))));

drop policy if exists support_events_select on public.support_ticket_events;
create policy support_events_select on public.support_ticket_events for select to authenticated using (
  public.staff_can_see_ticket(ticket_id)
  or (event <> 'internal_note' and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = (select auth.uid()))));

-- New ticket: number, student link, forced defaults, history, notify admins.
create or replace function public.support_ticket_before_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.ticket_no := public.next_code('ticket', 'TKT');
  new.student_id := (select id from public.students where profile_id = new.requester_id and archived_at is null);
  select full_name, role into new.requester_name, new.requester_role from public.profiles where id = new.requester_id;
  if not public.is_service_call() then
    new.status := 'open';
    new.assigned_to := null;
    new.assigned_name := null;
    new.resolution_note := null;
    new.resolved_at := null;
    new.closed_at := null;
    if new.priority = 'urgent' and not public.is_staff() then new.priority := 'high'; end if;
  end if;
  new.last_activity_at := now();
  return new;
end $$;
drop trigger if exists support_ticket_before_insert_trg on public.support_tickets;
create trigger support_ticket_before_insert_trg before insert on public.support_tickets
  for each row execute function public.support_ticket_before_insert();

create or replace function public.support_ticket_after_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.support_ticket_events (ticket_id, actor_id, event, to_value) values (new.id, auth.uid(), 'created', new.status);
  insert into public.notifications (recipient_id, type, title, body, link)
  select p.id, 'support_ticket', 'New support ticket ' || new.ticket_no, initcap(new.category) || ': ' || new.subject, '/support/' || new.id
  from public.profiles p where p.role = 'admin' and p.is_active and p.id <> new.requester_id;
  return new;
end $$;
drop trigger if exists support_ticket_after_insert_trg on public.support_tickets;
create trigger support_ticket_after_insert_trg after insert on public.support_tickets
  for each row execute function public.support_ticket_after_insert();

drop trigger if exists support_tickets_updated_at on public.support_tickets;
create trigger support_tickets_updated_at before update on public.support_tickets
  for each row execute function public.set_updated_at();
drop trigger if exists support_tickets_audit on public.support_tickets;
create trigger support_tickets_audit after insert or update on public.support_tickets
  for each row execute function public.audit_trigger();

create or replace function public.support_message_before_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select full_name, role into new.author_name, new.author_role from public.profiles where id = new.author_id;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists support_message_before_insert_trg on public.support_ticket_messages;
create trigger support_message_before_insert_trg before insert on public.support_ticket_messages
  for each row execute function public.support_message_before_insert();

-- Reply: activity time, status flip, notify the other side (never for staff-only notes to the requester).
create or replace function public.support_message_after_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t public.support_tickets;
begin
  select * into t from public.support_tickets where id = new.ticket_id;
  update public.support_tickets set last_activity_at = now() where id = t.id;
  if new.author_id = t.requester_id then
    if t.status in ('waiting_on_requester', 'resolved') then
      update public.support_tickets set status = 'open', resolved_at = null where id = t.id;
      insert into public.support_ticket_events (ticket_id, actor_id, event, from_value, to_value) values (t.id, new.author_id, 'status', t.status, 'open');
    end if;
    if t.assigned_to is not null then
      perform public.notify(t.assigned_to, 'support_ticket', 'Reply on ' || t.ticket_no, left(new.body, 200), '/support/' || t.id);
    else
      insert into public.notifications (recipient_id, type, title, body, link)
      select p.id, 'support_ticket', 'Reply on ' || t.ticket_no, left(new.body, 200), '/support/' || t.id
      from public.profiles p where p.role = 'admin' and p.is_active;
    end if;
  elsif not new.is_internal then
    perform public.notify(t.requester_id, 'support_ticket', 'Update on your ticket ' || t.ticket_no, left(new.body, 200), '/support/' || t.id);
  end if;
  insert into public.support_ticket_events (ticket_id, actor_id, event, to_value)
  values (t.id, new.author_id, case when new.is_internal then 'internal_note' else 'reply' end, null);
  return new;
end $$;
drop trigger if exists support_message_after_insert_trg on public.support_ticket_messages;
create trigger support_message_after_insert_trg after insert on public.support_ticket_messages
  for each row execute function public.support_message_after_insert();

-- Staff changes status / priority / assignment / resolution; requester may close or reopen own ticket.
create or replace function public.update_support_ticket(p_ticket uuid, p_status text default null, p_priority text default null,
  p_assigned_to uuid default null, p_unassign boolean default false, p_resolution_note text default null)
returns public.support_tickets language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t public.support_tickets;
  v_staff boolean;
  v_new_status text;
begin
  select * into t from public.support_tickets where id = p_ticket for update;
  if t.id is null then raise exception 'Ticket not found' using errcode = 'P0001'; end if;
  v_staff := public.staff_can_see_ticket(t.id);
  if not v_staff then
    if t.requester_id <> auth.uid() then raise exception 'Not allowed' using errcode = '42501'; end if;
    -- requester: only close a ticket, or reopen a resolved / closed one
    if p_priority is not null or p_assigned_to is not null or p_unassign or p_resolution_note is not null
       or p_status not in ('closed', 'open') then
      raise exception 'You can only close or reopen your own ticket.' using errcode = 'P0001';
    end if;
    if p_status = 'open' and t.status not in ('resolved', 'closed') then
      raise exception 'This ticket is already open.' using errcode = 'P0001';
    end if;
  end if;

  if p_assigned_to is not null then
    if not public.is_admin() then raise exception 'Only an admin can assign tickets.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.profiles where id = p_assigned_to and role in ('admin', 'trainer') and is_active) then
      raise exception 'Tickets can only be assigned to active staff.' using errcode = 'P0001';
    end if;
    if p_assigned_to is distinct from t.assigned_to then
      insert into public.support_ticket_events (ticket_id, actor_id, event, from_value, to_value)
      values (t.id, auth.uid(), 'assigned', t.assigned_to::text, p_assigned_to::text);
      perform public.notify(p_assigned_to, 'support_ticket', 'Ticket assigned to you: ' || t.ticket_no, t.subject, '/support/' || t.id);
      t.assigned_to := p_assigned_to;
      t.assigned_name := (select full_name from public.profiles where id = p_assigned_to);
    end if;
  elsif p_unassign and t.assigned_to is not null then
    if not public.is_admin() then raise exception 'Only an admin can assign tickets.' using errcode = 'P0001'; end if;
    insert into public.support_ticket_events (ticket_id, actor_id, event, from_value) values (t.id, auth.uid(), 'unassigned', t.assigned_to::text);
    t.assigned_to := null;
    t.assigned_name := null;
  end if;

  if p_priority is not null and p_priority <> t.priority then
    insert into public.support_ticket_events (ticket_id, actor_id, event, from_value, to_value) values (t.id, auth.uid(), 'priority', t.priority, p_priority);
    t.priority := p_priority;
  end if;

  if p_resolution_note is not null then t.resolution_note := nullif(btrim(p_resolution_note), ''); end if;

  v_new_status := coalesce(p_status, t.status);
  if v_new_status <> t.status then
    if v_new_status = 'resolved' and coalesce(t.resolution_note, '') = '' then
      raise exception 'Add a resolution note before marking the ticket resolved.' using errcode = 'P0001';
    end if;
    insert into public.support_ticket_events (ticket_id, actor_id, event, from_value, to_value) values (t.id, auth.uid(), 'status', t.status, v_new_status);
    if auth.uid() <> t.requester_id then
      perform public.notify(t.requester_id, 'support_ticket', 'Ticket ' || t.ticket_no || ' is now ' || replace(v_new_status, '_', ' '),
        coalesce(case when v_new_status = 'resolved' then t.resolution_note end, t.subject), '/support/' || t.id);
    end if;
    t.resolved_at := case when v_new_status = 'resolved' then now() when v_new_status in ('open', 'in_progress', 'waiting_on_requester') then null else t.resolved_at end;
    t.closed_at := case when v_new_status = 'closed' then now() else null end;
    t.status := v_new_status;
  end if;

  update public.support_tickets set status = t.status, priority = t.priority, assigned_to = t.assigned_to, assigned_name = t.assigned_name,
    resolution_note = t.resolution_note, resolved_at = t.resolved_at, closed_at = t.closed_at, last_activity_at = now()
  where id = t.id returning * into t;
  return t;
end $$;
revoke execute on function public.update_support_ticket(uuid, text, text, uuid, boolean, text) from public, anon;
grant execute on function public.update_support_ticket(uuid, text, text, uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- Private bucket for ticket attachments: <ticket_id>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('support-files', 'support-files', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'])
on conflict (id) do nothing;

drop policy if exists "support files read" on storage.objects;
create policy "support files read" on storage.objects for select to authenticated using (
  bucket_id = 'support-files' and public.can_see_ticket(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "support files upload" on storage.objects;
create policy "support files upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'support-files' and public.can_see_ticket(public.try_uuid((storage.foldername(name))[1])));

-- Rollback (manual): drop table public.support_ticket_events, public.support_ticket_messages, public.support_tickets;
-- drop function public.update_support_ticket(uuid, text, text, uuid, boolean, text); delete the bucket 'support-files' when empty.

-- ===== 20261208000300_notices_events.sql =====
-- =====================================================================
-- K. Notice board and events (extends announcements; additive)
--
-- Reuses announcements (audience all / students / trainers / batch, pin,
-- expiry) and its notification trigger. Adds:
--   * announcements.category        general / batch / holiday / workshop / seminar / event / exam / fees
--   * announcements.notified_at     notifications are sent once, at publish time
--   * scheduled publishing          published_at in the future = scheduled; pg_cron
--                                   sends the notifications when the time comes
--   * announcement_reads            read / unread per person
--   * academy_events                workshops, seminars, events (draft → published → cancelled)
--   * event_registrations           optional registration with capacity and deadline
-- Existing announcements keep working: they are marked notified (they were).
-- Safe to run more than once.
-- =====================================================================

alter table public.announcements add column if not exists category text not null default 'general';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'announcements_category_check') then
    alter table public.announcements add constraint announcements_category_check
      check (category in ('general', 'batch', 'holiday', 'workshop', 'seminar', 'event', 'exam', 'fees'));
  end if;
end $$;
alter table public.announcements add column if not exists notified_at timestamptz;
update public.announcements set notified_at = coalesce(notified_at, published_at) where notified_at is null and published_at <= now();

-- Notify on insert only when the notice is already live; scheduled ones are sent by the job below.
create or replace function public.send_announcement_notifications(a public.announcements)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if a.audience = 'batch' then
    perform public.notify_batch_students(a.batch_id, 'announcement', a.title, left(a.body, 200), '/announcements');
    insert into public.notifications (recipient_id, type, title, body, link)
    select t.profile_id, 'announcement', a.title, left(a.body, 200), '/announcements'
    from public.batch_trainers bt join public.trainers t on t.id = bt.trainer_id
    where bt.batch_id = a.batch_id and t.profile_id is not null and t.profile_id is distinct from a.created_by;
  else
    insert into public.notifications (recipient_id, type, title, body, link)
    select p.id, 'announcement', a.title, left(a.body, 200), '/announcements'
    from public.profiles p
    where p.is_active and p.id is distinct from a.created_by
      and (a.audience = 'all' or (a.audience = 'students' and p.role = 'student')
           or (a.audience = 'trainers' and p.role = 'trainer'));
  end if;
  update public.announcements set notified_at = now() where id = a.id;
end $$;
revoke execute on function public.send_announcement_notifications(public.announcements) from public, anon, authenticated;

create or replace function public.announcements_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.published_at <= now() and new.notified_at is null then
    perform public.send_announcement_notifications(new);
  end if;
  return new;
end $$;

create or replace function public.publish_scheduled_announcements_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.announcements;
  v_count int := 0;
begin
  for a in select * from public.announcements
           where notified_at is null and published_at <= now() and (expires_at is null or expires_at > now())
           for update skip locked loop
    perform public.send_announcement_notifications(a);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke execute on function public.publish_scheduled_announcements_internal() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Read / unread
-- ---------------------------------------------------------------------
create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (announcement_id, profile_id)
);
alter table public.announcement_reads enable row level security;
grant select, insert on public.announcement_reads to authenticated;
grant all on public.announcement_reads to service_role;
drop policy if exists announcement_reads_select on public.announcement_reads;
create policy announcement_reads_select on public.announcement_reads for select to authenticated using (
  profile_id = (select auth.uid()) or (select public.is_admin())
  or exists (select 1 from public.announcements a where a.id = announcement_id and a.created_by = (select auth.uid())));
drop policy if exists announcement_reads_insert on public.announcement_reads;
create policy announcement_reads_insert on public.announcement_reads for insert to authenticated with check (
  profile_id = (select auth.uid()) and exists (select 1 from public.announcements a where a.id = announcement_id));

create or replace function public.mark_announcements_read(p_ids uuid[])
returns int language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_count int;
begin
  insert into public.announcement_reads (announcement_id, profile_id)
  select a.id, auth.uid() from public.announcements a where a.id = any (p_ids)   -- RLS: only notices the caller can see
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
grant execute on function public.mark_announcements_read(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Events: workshops, seminars, academy events
-- ---------------------------------------------------------------------
create table if not exists public.academy_events (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null check (length(trim(title)) between 3 and 150),
  description           text check (description is null or length(description) <= 5000),
  kind                  text not null default 'event' check (kind in ('workshop', 'seminar', 'event', 'holiday')),
  starts_at             timestamptz not null,
  ends_at               timestamptz not null,
  location              text check (location is null or length(location) <= 200),
  meeting_url           text check (meeting_url is null or meeting_url ~* '^https://[^\s]+$'),
  batch_id              uuid references public.batches (id) on delete cascade,   -- null = whole academy
  registration_required boolean not null default false,
  capacity              int check (capacity is null or capacity between 1 and 5000),
  registration_deadline timestamptz,
  status                text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  published_at          timestamptz,
  created_by            uuid references public.profiles (id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists academy_events_time_idx on public.academy_events (starts_at);

create table if not exists public.event_registrations (
  event_id    uuid not null references public.academy_events (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'registered' check (status in ('registered', 'cancelled')),
  registered_at timestamptz not null default now(),
  cancelled_at  timestamptz,
  primary key (event_id, profile_id)
);

alter table public.academy_events enable row level security;
alter table public.event_registrations enable row level security;
grant select, insert, update, delete on public.academy_events to authenticated;
grant select on public.event_registrations to authenticated;
grant all on public.academy_events, public.event_registrations to service_role;

drop policy if exists academy_events_select on public.academy_events;
create policy academy_events_select on public.academy_events for select to authenticated using (
  (select public.is_admin())
  or (status <> 'draft' and (batch_id is null
      or batch_id = any ((select public.my_batch_ids())::uuid[])
      or batch_id = any ((select public.my_enrolled_batch_ids())::uuid[]))));
drop policy if exists academy_events_admin_write on public.academy_events;
create policy academy_events_admin_write on public.academy_events for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists event_registrations_select on public.event_registrations;
create policy event_registrations_select on public.event_registrations for select to authenticated using (
  profile_id = (select auth.uid()) or (select public.is_admin()));

drop trigger if exists academy_events_updated_at on public.academy_events;
create trigger academy_events_updated_at before update on public.academy_events
  for each row execute function public.set_updated_at();
drop trigger if exists academy_events_audit on public.academy_events;
create trigger academy_events_audit after insert or update or delete on public.academy_events
  for each row execute function public.audit_trigger();

-- Publish / cancel notifications.
create or replace function public.academy_events_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := (select timezone from public.academy_settings where id = 1);
  v_title text;
  v_body text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    new.published_at := now();
    v_title := initcap(new.kind) || ': ' || new.title;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status = 'published' then
    v_title := 'Cancelled: ' || new.title;
  else
    return new;
  end if;
  v_body := to_char(new.starts_at at time zone v_tz, 'DD Mon YYYY HH24:MI') || coalesce(' · ' || new.location, '');
  if new.batch_id is not null then
    perform public.notify_batch_students(new.batch_id, 'event', v_title, v_body, '/events');
  else
    insert into public.notifications (recipient_id, type, title, body, link)
    select p.id, 'event', v_title, v_body, '/events' from public.profiles p
    where p.is_active and p.role in ('student', 'trainer') and p.id is distinct from auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists academy_events_notify_trg on public.academy_events;
create trigger academy_events_notify_trg before insert or update of status on public.academy_events
  for each row execute function public.academy_events_notify();

-- Register / cancel registration (capacity + deadline checked under a row lock).
create or replace function public.register_for_event(p_event uuid, p_cancel boolean default false)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.academy_events;
  v_taken int;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into e from public.academy_events where id = p_event for update;
  if e.id is null or e.status <> 'published' then raise exception 'This event is not open.' using errcode = 'P0001'; end if;
  if e.batch_id is not null and not (e.batch_id = any (public.my_enrolled_batch_ids()) or e.batch_id = any (public.my_batch_ids())) then
    raise exception 'This event is for another batch.' using errcode = '42501';
  end if;
  if p_cancel then
    update public.event_registrations set status = 'cancelled', cancelled_at = now()
     where event_id = e.id and profile_id = auth.uid() and status = 'registered';
    return 'cancelled';
  end if;
  if not e.registration_required then raise exception 'This event does not need registration.' using errcode = 'P0001'; end if;
  if e.starts_at <= now() or (e.registration_deadline is not null and e.registration_deadline < now()) then
    raise exception 'Registration has closed.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.event_registrations where event_id = e.id and profile_id = auth.uid() and status = 'registered') then
    return 'already_registered';
  end if;
  select count(*) into v_taken from public.event_registrations where event_id = e.id and status = 'registered';
  if e.capacity is not null and v_taken >= e.capacity then raise exception 'This event is full.' using errcode = 'P0001'; end if;
  insert into public.event_registrations (event_id, profile_id) values (e.id, auth.uid())
  on conflict (event_id, profile_id) do update set status = 'registered', registered_at = now(), cancelled_at = null;
  return 'registered';
end $$;
revoke execute on function public.register_for_event(uuid, boolean) from public, anon;
grant execute on function public.register_for_event(uuid, boolean) to authenticated;

-- Seat counts without exposing who registered.
create or replace function public.event_seat_counts(p_events uuid[])
returns table (event_id uuid, registered int) language sql stable security definer set search_path = public, pg_temp as $$
  select r.event_id, count(*)::int from public.event_registrations r
  where r.event_id = any (p_events) and r.status = 'registered'
    and exists (select 1 from public.academy_events e where e.id = r.event_id and (e.status <> 'draft' or public.is_admin()))
  group by r.event_id;
$$;
grant execute on function public.event_seat_counts(uuid[]) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-scheduled-notices';
    perform cron.schedule('briwon-scheduled-notices', '*/10 * * * *', 'select public.publish_scheduled_announcements_internal();');
  end if;
end $$;

-- Rollback (manual): drop table public.event_registrations, public.academy_events, public.announcement_reads;
-- alter table public.announcements drop column category, drop column notified_at; select cron.unschedule('briwon-scheduled-notices');

notify pgrst, 'reload schema';
commit;
