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
