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
