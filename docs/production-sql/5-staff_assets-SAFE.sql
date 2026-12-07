-- =====================================================================
-- Briwon Academy · step1-SAFE · G. Staff management + H. Inventory & assets
--
-- WHAT IT DOES: only ADDS 5 new tables (staff_profiles, staff_leave, assets,
-- asset_assignments, asset_maintenance), their security rules (RLS) and
-- functions. It also UPDATES two timetable functions (session_conflicts,
-- class_sessions_guard) so that APPROVED mentor leave blocks NEW classes for
-- that mentor; existing classes are not changed.
-- It does NOT change or delete any existing data. No staff details, leave,
-- assets, prices or warranty dates are created: everything starts empty.
-- Runs in ONE transaction: if anything fails, nothing is changed. Safe to run twice.
--
-- Needs the earlier step1-SAFE files (especially timetable/helpdesk) first.
--
-- HOW: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Then run step2-check-READONLY.sql and send me the result.
-- =====================================================================
begin;
-- =====================================================================
-- G. Staff (mentor) management (additive)
--
--   staff_profiles  HR details for a mentor, kept OUT of the trainers table
--                   (which students can read for mentor names). Only admins and
--                   the mentor themself can read it; nothing here is visible to
--                   students. All fields optional: filled in by the academy, never
--                   guessed.
--   staff_leave     mentor leave requests: pending → approved / rejected / cancelled.
--                   Approved leave blocks NEW classes for that mentor on those days
--                   (existing classes are listed for the admin to reassign).
--   staff_workload()  admin-only numbers per mentor: batches, classes and hours this
--                   week, submissions waiting for review, open tickets assigned.
--
-- Staff permissions stay separate from student permissions: students have no
-- policy on either table; mentors see only their own rows; admins see all.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.staff_profiles (
  trainer_id         uuid primary key references public.trainers (id) on delete cascade,
  employment_type    text check (employment_type in ('full_time', 'part_time', 'visiting', 'intern')),
  joining_date       date,
  qualifications     text check (qualifications is null or length(qualifications) <= 1000),
  experience_years   numeric(4,1) check (experience_years is null or experience_years between 0 and 60),
  skills             text[] not null default '{}',
  bio                text check (bio is null or length(bio) <= 1500),
  max_weekly_hours   int check (max_weekly_hours is null or max_weekly_hours between 1 and 80),
  admin_notes        text check (admin_notes is null or length(admin_notes) <= 2000),
  updated_by         uuid references public.profiles (id),
  updated_at         timestamptz not null default now(),
  created_at         timestamptz not null default now()
);

create table if not exists public.staff_leave (
  id            uuid primary key default gen_random_uuid(),
  trainer_id    uuid not null references public.trainers (id) on delete cascade,
  kind          text not null check (kind in ('casual', 'sick', 'personal', 'training', 'other')),
  start_date    date not null,
  end_date      date not null,
  reason        text not null check (length(trim(reason)) between 3 and 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  review_note   text check (review_note is null or length(review_note) <= 500),
  reviewed_by   uuid references public.profiles (id),
  reviewed_at   timestamptz,
  created_by    uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint staff_leave_dates_ck check (end_date >= start_date and end_date - start_date <= 60)
);
create index if not exists staff_leave_trainer_idx on public.staff_leave (trainer_id, start_date);

-- Mentors may edit only bio, skills and qualifications of their own profile.
create or replace function public.staff_profiles_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() and not public.is_service_call() then
    if new.trainer_id is distinct from public.my_trainer_id() then raise exception 'Not allowed' using errcode = '42501'; end if;
    if tg_op = 'INSERT' then
      new.employment_type := null; new.joining_date := null; new.experience_years := null; new.max_weekly_hours := null; new.admin_notes := null;
    else
      new.employment_type := old.employment_type; new.joining_date := old.joining_date; new.experience_years := old.experience_years;
      new.max_weekly_hours := old.max_weekly_hours; new.admin_notes := old.admin_notes; new.trainer_id := old.trainer_id;
    end if;
  end if;
  new.skills := (select coalesce(array_agg(distinct trim(s)), '{}') from unnest(new.skills) s where length(trim(s)) between 1 and 40);
  if cardinality(new.skills) > 20 then raise exception 'At most 20 skills.' using errcode = 'P0001'; end if;
  new.updated_by := auth.uid(); new.updated_at := now();
  return new;
end $$;
drop trigger if exists staff_profiles_guard_trg on public.staff_profiles;
create trigger staff_profiles_guard_trg before insert or update on public.staff_profiles
  for each row execute function public.staff_profiles_guard();
drop trigger if exists staff_profiles_audit on public.staff_profiles;
create trigger staff_profiles_audit after insert or update or delete on public.staff_profiles
  for each row execute function public.audit_trigger();

-- Leave: mentors create their own pending requests and may cancel them; only admins decide.
create or replace function public.staff_leave_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() then
      if new.trainer_id is distinct from public.my_trainer_id() then raise exception 'You can only request your own leave.' using errcode = '42501'; end if;
      if new.start_date < (now() at time zone 'Asia/Kolkata')::date - 7 then raise exception 'Leave more than a week in the past must be added by an admin.' using errcode = 'P0001'; end if;
      new.status := 'pending';
    end if;
    if exists (select 1 from public.staff_leave l where l.trainer_id = new.trainer_id and l.status in ('pending', 'approved')
               and l.start_date <= new.end_date and l.end_date >= new.start_date) then
      raise exception 'You already have leave for some of these days.' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid(); new.reviewed_by := null; new.reviewed_at := null;
    if new.status = 'approved' then new.reviewed_by := auth.uid(); new.reviewed_at := now(); end if;
    return new;
  end if;
  new.id := old.id; new.trainer_id := old.trainer_id; new.created_by := old.created_by; new.created_at := old.created_at;
  if not public.is_admin() then
    if not (old.status in ('pending', 'approved') and new.status = 'cancelled') then
      raise exception 'You can only cancel your own request. An admin approves leave.' using errcode = '42501';
    end if;
    new.kind := old.kind; new.start_date := old.start_date; new.end_date := old.end_date; new.reason := old.reason;
    new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
  elsif new.status <> old.status and new.status in ('approved', 'rejected') then
    if old.status <> 'pending' then raise exception 'Only pending requests can be approved or rejected.' using errcode = 'P0001'; end if;
    if new.status = 'rejected' and length(trim(coalesce(new.review_note, ''))) < 3 then
      raise exception 'Write a short reason for the mentor.' using errcode = 'P0001';
    end if;
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists staff_leave_guard_trg on public.staff_leave;
create trigger staff_leave_guard_trg before insert or update on public.staff_leave
  for each row execute function public.staff_leave_guard();
drop trigger if exists staff_leave_audit on public.staff_leave;
create trigger staff_leave_audit after insert or update on public.staff_leave
  for each row execute function public.audit_trigger();

create or replace function public.staff_leave_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_profile uuid; v_name text;
begin
  select profile_id, full_name into v_profile, v_name from public.trainers where id = new.trainer_id;
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications (recipient_id, type, title, body, link)
    select p.id, 'general', 'Mentor leave request', v_name || ': ' || new.start_date || ' to ' || new.end_date, '/admin/staff?tab=leave'
    from public.profiles p where p.role = 'admin' and p.is_active;
  elsif tg_op = 'UPDATE' and new.status <> old.status and new.status in ('approved', 'rejected') and v_profile is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (v_profile, 'general', 'Leave ' || new.status, new.start_date || ' to ' || new.end_date || coalesce(': ' || new.review_note, ''), '/trainer/staff');
  end if;
  return null;
end $$;
drop trigger if exists staff_leave_notify_trg on public.staff_leave;
create trigger staff_leave_notify_trg after insert or update on public.staff_leave
  for each row execute function public.staff_leave_notify();

alter table public.staff_profiles enable row level security;
alter table public.staff_leave enable row level security;

drop policy if exists staff_profiles_select on public.staff_profiles;
create policy staff_profiles_select on public.staff_profiles for select to authenticated
  using (public.is_admin() or trainer_id = public.my_trainer_id());
drop policy if exists staff_profiles_insert on public.staff_profiles;
create policy staff_profiles_insert on public.staff_profiles for insert to authenticated
  with check (public.is_admin() or trainer_id = public.my_trainer_id());
drop policy if exists staff_profiles_update on public.staff_profiles;
create policy staff_profiles_update on public.staff_profiles for update to authenticated
  using (public.is_admin() or trainer_id = public.my_trainer_id()) with check (public.is_admin() or trainer_id = public.my_trainer_id());

drop policy if exists staff_leave_select on public.staff_leave;
create policy staff_leave_select on public.staff_leave for select to authenticated
  using (public.is_admin() or trainer_id = public.my_trainer_id());
drop policy if exists staff_leave_insert on public.staff_leave;
create policy staff_leave_insert on public.staff_leave for insert to authenticated
  with check (public.is_admin() or trainer_id = public.my_trainer_id());
drop policy if exists staff_leave_update on public.staff_leave;
create policy staff_leave_update on public.staff_leave for update to authenticated
  using (public.is_admin() or trainer_id = public.my_trainer_id()) with check (public.is_admin() or trainer_id = public.my_trainer_id());

-- Classes a mentor has during a leave request (for reassignment).
create or replace function public.sessions_during_leave(p_leave uuid)
returns table (session_id uuid, batch_code text, title text, starts_at timestamptz, status text)
language sql stable security definer set search_path = public, pg_temp as $$
  select cs.id, b.code, cs.title, cs.starts_at, cs.status
  from public.staff_leave l
  join public.class_sessions cs on cs.trainer_id = l.trainer_id and cs.status = 'scheduled'
   and (cs.starts_at at time zone coalesce((select timezone from public.academy_settings where id = 1), 'Asia/Kolkata'))::date between l.start_date and l.end_date
  join public.batches b on b.id = cs.batch_id
  where l.id = p_leave and (public.is_admin() or l.trainer_id = public.my_trainer_id())
  order by cs.starts_at;
$$;
revoke execute on function public.sessions_during_leave(uuid) from public, anon;
grant execute on function public.sessions_during_leave(uuid) to authenticated;

-- Admin-only workload numbers per active mentor (computed, nothing stored).
create or replace function public.staff_workload(p_week_start date default null)
returns table (trainer_id uuid, full_name text, trainer_code text, status text, batches int, classes_week int, hours_week numeric,
               max_weekly_hours int, reviews_waiting int, tickets_open int, leave_days_upcoming int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz text := coalesce((select timezone from public.academy_settings where id = 1), 'Asia/Kolkata');
  v_from date := coalesce(p_week_start, date_trunc('week', now() at time zone v_tz)::date);
begin
  if not public.is_admin() then raise exception 'Only admins can see workload.' using errcode = '42501'; end if;
  return query
  select t.id, t.full_name, t.trainer_code, t.status,
    (select count(*)::int from public.batch_trainers bt join public.batches b on b.id = bt.batch_id where bt.trainer_id = t.id and b.status in ('planned', 'active')),
    (select count(*)::int from public.class_sessions cs where cs.trainer_id = t.id and cs.status <> 'cancelled'
       and (cs.starts_at at time zone v_tz)::date between v_from and v_from + 6),
    (select coalesce(round(sum(extract(epoch from cs.ends_at - cs.starts_at)) / 3600.0, 1), 0) from public.class_sessions cs where cs.trainer_id = t.id and cs.status <> 'cancelled'
       and (cs.starts_at at time zone v_tz)::date between v_from and v_from + 6),
    sp.max_weekly_hours,
    (select count(*)::int from public.submissions s join public.assignments a on a.id = s.assignment_id
       join public.batch_trainers bt on bt.batch_id = a.batch_id and bt.trainer_id = t.id
       where s.status in ('submitted', 'under_review')),
    (select count(*)::int from public.support_tickets st where st.assigned_to = t.profile_id and st.status in ('open', 'in_progress', 'waiting_on_requester')),
    (select coalesce(sum(least(l.end_date, (now() at time zone v_tz)::date + 30) - greatest(l.start_date, (now() at time zone v_tz)::date) + 1), 0)::int
       from public.staff_leave l where l.trainer_id = t.id and l.status = 'approved'
       and l.end_date >= (now() at time zone v_tz)::date and l.start_date <= (now() at time zone v_tz)::date + 30)
  from public.trainers t left join public.staff_profiles sp on sp.trainer_id = t.id
  order by t.full_name;
end $$;
revoke execute on function public.staff_workload(date) from public, anon;
grant execute on function public.staff_workload(date) to authenticated;

-- Approved leave now blocks new classes for that mentor (existing classes are untouched).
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
  if p_trainer is not null then
    for r in select l.kind, l.start_date, l.end_date from public.staff_leave l
             where l.trainer_id = p_trainer and l.status = 'approved'
               and (p_start at time zone v_tz)::date between l.start_date and l.end_date loop
      v_out := v_out || jsonb_build_object('kind', 'mentor_leave', 'label', initcap(replace(r.kind, '_', ' ')) || ' leave ' || r.start_date || ' to ' || r.end_date);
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
    elsif v_first ->> 'kind' = 'mentor_leave' then
      raise exception 'The mentor is on approved leave that day (%). Pick another mentor or date.', v_first ->> 'label' using errcode = 'P0001';
    elsif v_first ->> 'kind' = 'mentor' then
      raise exception 'The mentor already has a class at that time (%).', v_first ->> 'label' using errcode = 'P0001';
    else
      raise exception 'That room is already booked at that time (%).', v_first ->> 'label' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- Rollback (manual): drop table public.staff_leave, public.staff_profiles; drop function public.staff_workload(date),
-- public.sessions_during_leave(uuid), public.staff_leave_guard(), public.staff_leave_notify(), public.staff_profiles_guard();
-- re-run session_conflicts / class_sessions_guard from 20261208000100_timetable_holidays.sql.

-- =====================================================================
-- H. Inventory and assets (additive)
--
--   assets              each item: tag AST-YYYY-NNNN (server-generated), name, category,
--                       serial number, location, condition, status.
--                       purchase_date, purchase_price, warranty_until and supplier are
--                       OPTIONAL and stay empty ("not recorded") until an admin enters
--                       them from a real bill or warranty card. Nothing is guessed.
--   asset_assignments   who has it (staff or student) or which room / batch, from when,
--                       due back, condition out / in; one open assignment per asset
--   asset_maintenance   repairs and servicing: issue, vendor, status, cost (optional)
--
-- Who sees what (RLS): admins manage everything. A mentor or student sees only the
-- assets currently or previously assigned to them (name, tag, serial, dates,
-- condition), never prices, suppliers or other people's assignments.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.assets (
  id               uuid primary key default gen_random_uuid(),
  asset_tag        text unique,
  name             text not null check (length(trim(name)) between 2 and 150),
  category         text not null check (category in ('laptop', 'desktop', 'projector', 'display', 'network', 'furniture', 'software_license', 'peripheral', 'other')),
  brand_model      text check (brand_model is null or length(brand_model) <= 150),
  serial_number    text check (serial_number is null or length(serial_number) <= 100),
  location         text check (location is null or length(location) <= 150),
  condition        text not null default 'good' check (condition in ('new', 'good', 'fair', 'poor', 'damaged')),
  status           text not null default 'available' check (status in ('available', 'assigned', 'maintenance', 'lost', 'retired')),
  purchase_date    date,
  purchase_price   numeric(12,2) check (purchase_price is null or purchase_price >= 0),
  warranty_until   date,
  supplier         text check (supplier is null or length(supplier) <= 150),
  invoice_ref      text check (invoice_ref is null or length(invoice_ref) <= 100),
  notes            text check (notes is null or length(notes) <= 2000),
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint assets_warranty_ck check (warranty_until is null or purchase_date is null or warranty_until >= purchase_date)
);
create unique index if not exists assets_serial_uq on public.assets (lower(serial_number)) where serial_number is not null;
create index if not exists assets_status_idx on public.assets (status, category);

create table if not exists public.asset_assignments (
  id              uuid primary key default gen_random_uuid(),
  asset_id        uuid not null references public.assets (id) on delete cascade,
  profile_id      uuid references public.profiles (id) on delete restrict,
  holder_name     text,
  batch_id        uuid references public.batches (id) on delete restrict,
  location        text check (location is null or length(location) <= 150),
  assigned_at     timestamptz not null default now(),
  due_back        date,
  condition_out   text not null check (condition_out in ('new', 'good', 'fair', 'poor', 'damaged')),
  returned_at     timestamptz,
  condition_in    text check (condition_in in ('new', 'good', 'fair', 'poor', 'damaged')),
  notes           text check (notes is null or length(notes) <= 1000),
  assigned_by     uuid references public.profiles (id) default auth.uid(),
  received_by     uuid references public.profiles (id),
  constraint asset_assignment_target_ck check (profile_id is not null or batch_id is not null or location is not null)
);
create unique index if not exists asset_assignments_open_uq on public.asset_assignments (asset_id) where returned_at is null;
create index if not exists asset_assignments_profile_idx on public.asset_assignments (profile_id);

create table if not exists public.asset_maintenance (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets (id) on delete cascade,
  issue        text not null check (length(trim(issue)) between 3 and 1000),
  vendor       text check (vendor is null or length(vendor) <= 150),
  status       text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  cost         numeric(12,2) check (cost is null or cost >= 0),
  resolution   text check (resolution is null or length(resolution) <= 1000),
  opened_at    timestamptz not null default now(),
  resolved_at  timestamptz,
  opened_by    uuid references public.profiles (id) default auth.uid()
);
create index if not exists asset_maintenance_asset_idx on public.asset_maintenance (asset_id, opened_at desc);

create or replace function public.assets_before()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.asset_tag := public.next_code('asset', 'AST');
    new.created_by := auth.uid();
    if new.status not in ('available', 'retired') then new.status := 'available'; end if;
  else
    new.asset_tag := old.asset_tag; new.created_by := old.created_by; new.created_at := old.created_at;
    -- 'assigned' and 'maintenance' follow the assignment / repair records
    if current_setting('briwon.asset_internal', true) is distinct from '1' and new.status is distinct from old.status
       and (new.status in ('assigned', 'maintenance') or old.status in ('assigned', 'maintenance')) then
      raise exception 'Use Assign / Return or Maintenance to change this status.' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists assets_before_trg on public.assets;
create trigger assets_before_trg before insert or update on public.assets
  for each row execute function public.assets_before();
drop trigger if exists assets_audit on public.assets;
create trigger assets_audit after insert or update or delete on public.assets
  for each row execute function public.audit_trigger();
drop trigger if exists asset_assignments_audit on public.asset_assignments;
create trigger asset_assignments_audit after insert or update on public.asset_assignments
  for each row execute function public.audit_trigger();
drop trigger if exists asset_maintenance_audit on public.asset_maintenance;
create trigger asset_maintenance_audit after insert or update on public.asset_maintenance
  for each row execute function public.audit_trigger();

alter table public.assets enable row level security;
alter table public.asset_assignments enable row level security;
alter table public.asset_maintenance enable row level security;

drop policy if exists assets_admin on public.assets;
create policy assets_admin on public.assets for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists asset_assignments_select on public.asset_assignments;
create policy asset_assignments_select on public.asset_assignments for select to authenticated
  using (public.is_admin() or profile_id = auth.uid());
drop policy if exists asset_maintenance_admin on public.asset_maintenance;
create policy asset_maintenance_admin on public.asset_maintenance for select to authenticated using (public.is_admin());
-- assignments and maintenance are written only through the functions below

-- Holders see their own equipment without prices or suppliers.
create or replace function public.my_assets()
returns table (asset_tag text, name text, category text, brand_model text, serial_number text, assigned_at timestamptz,
               due_back date, returned_at timestamptz, condition_out text, condition_in text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.asset_tag, a.name, a.category, a.brand_model, a.serial_number, x.assigned_at, x.due_back, x.returned_at, x.condition_out, x.condition_in
  from public.asset_assignments x join public.assets a on a.id = x.asset_id
  where x.profile_id = auth.uid() order by x.returned_at nulls first, x.assigned_at desc;
$$;
revoke execute on function public.my_assets() from public, anon;
grant execute on function public.my_assets() to authenticated;

create or replace function public.assign_asset(p_asset uuid, p_profile uuid, p_batch uuid, p_location text, p_due date, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.assets; v_id uuid; v_name text;
begin
  if not public.is_admin() then raise exception 'Only admins assign assets.' using errcode = '42501'; end if;
  select * into a from public.assets where id = p_asset for update;
  if a.id is null then raise exception 'Asset not found.' using errcode = 'P0001'; end if;
  if a.status <> 'available' then raise exception 'This asset is %: return it or close the repair first.', a.status using errcode = 'P0001'; end if;
  if p_profile is null and p_batch is null and nullif(trim(coalesce(p_location, '')), '') is null then
    raise exception 'Choose a person, a batch or a room.' using errcode = 'P0001';
  end if;
  if p_due is not null and p_due < (now() at time zone 'Asia/Kolkata')::date then raise exception 'The due date is in the past.' using errcode = 'P0001'; end if;
  if p_profile is not null then
    select full_name into v_name from public.profiles where id = p_profile and is_active;
    if v_name is null then raise exception 'That person is not an active user.' using errcode = 'P0001'; end if;
  end if;
  insert into public.asset_assignments (asset_id, profile_id, holder_name, batch_id, location, due_back, condition_out, notes, assigned_by)
  values (a.id, p_profile, v_name, p_batch, nullif(trim(coalesce(p_location, '')), ''), p_due, a.condition, nullif(trim(coalesce(p_notes, '')), ''), auth.uid())
  returning id into v_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'assigned' where id = a.id;
  perform set_config('briwon.asset_internal', '', true);
  if p_profile is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (p_profile, 'general', 'Equipment issued to you', a.name || ' (' || a.asset_tag || ')' || coalesce(', due back ' || p_due, ''), '/account');
  end if;
  return v_id;
end $$;
revoke execute on function public.assign_asset(uuid, uuid, uuid, text, date, text) from public, anon;
grant execute on function public.assign_asset(uuid, uuid, uuid, text, date, text) to authenticated;

create or replace function public.return_asset(p_asset uuid, p_condition text, p_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare x public.asset_assignments;
begin
  if not public.is_admin() then raise exception 'Only admins receive returns.' using errcode = '42501'; end if;
  if p_condition not in ('new', 'good', 'fair', 'poor', 'damaged') then raise exception 'Choose the condition.' using errcode = 'P0001'; end if;
  select * into x from public.asset_assignments where asset_id = p_asset and returned_at is null for update;
  if x.id is null then raise exception 'This asset is not assigned.' using errcode = 'P0001'; end if;
  update public.asset_assignments set returned_at = now(), condition_in = p_condition, received_by = auth.uid(),
    notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes) where id = x.id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'available', condition = p_condition where id = p_asset;
  perform set_config('briwon.asset_internal', '', true);
end $$;
revoke execute on function public.return_asset(uuid, text, text) from public, anon;
grant execute on function public.return_asset(uuid, text, text) to authenticated;

-- Open a repair (asset goes to maintenance) or update / resolve it.
create or replace function public.asset_maintenance_open(p_asset uuid, p_issue text, p_vendor text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.assets; v_id uuid;
begin
  if not public.is_admin() then raise exception 'Only admins log repairs.' using errcode = '42501'; end if;
  select * into a from public.assets where id = p_asset for update;
  if a.id is null then raise exception 'Asset not found.' using errcode = 'P0001'; end if;
  if a.status <> 'available' then raise exception 'Return the asset before sending it for repair.' using errcode = 'P0001'; end if;
  insert into public.asset_maintenance (asset_id, issue, vendor, opened_by) values (a.id, p_issue, nullif(trim(coalesce(p_vendor, '')), ''), auth.uid()) returning id into v_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'maintenance' where id = a.id;
  perform set_config('briwon.asset_internal', '', true);
  return v_id;
end $$;
revoke execute on function public.asset_maintenance_open(uuid, text, text) from public, anon;
grant execute on function public.asset_maintenance_open(uuid, text, text) to authenticated;

create or replace function public.asset_maintenance_close(p_id uuid, p_resolution text, p_cost numeric, p_condition text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.asset_maintenance;
begin
  if not public.is_admin() then raise exception 'Only admins close repairs.' using errcode = '42501'; end if;
  select * into m from public.asset_maintenance where id = p_id for update;
  if m.id is null or m.status = 'resolved' then raise exception 'Repair not found or already closed.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_resolution, ''))) < 3 then raise exception 'Write what was done.' using errcode = 'P0001'; end if;
  if p_condition not in ('new', 'good', 'fair', 'poor', 'damaged') then raise exception 'Choose the condition.' using errcode = 'P0001'; end if;
  update public.asset_maintenance set status = 'resolved', resolution = p_resolution, cost = p_cost, resolved_at = now() where id = p_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'available', condition = p_condition where id = m.asset_id;
  perform set_config('briwon.asset_internal', '', true);
end $$;
revoke execute on function public.asset_maintenance_close(uuid, text, numeric, text) from public, anon;
grant execute on function public.asset_maintenance_close(uuid, text, numeric, text) to authenticated;

-- Rollback (manual): drop table public.asset_maintenance, public.asset_assignments, public.assets;
-- drop the functions above (my_assets, assign_asset, return_asset, asset_maintenance_open/close, assets_before).

notify pgrst, 'reload schema';
commit;
