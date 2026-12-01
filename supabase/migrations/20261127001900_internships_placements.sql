-- =====================================================================
-- Stage 7: internships and placements
--  * internship final evaluation (score + written evaluation), required
--    before completion can be approved; history of progress updates
--  * placement statuses as the academy names them (Interviewed, Placed),
--    a separate offer status, resume link, mock interview records
-- =====================================================================

-- ---------------------------------------------------------------------
-- Internships
-- ---------------------------------------------------------------------
alter table public.internships
  add column final_score numeric(5,2) check (final_score between 0 and 100),
  add column final_evaluation text,
  add column evaluated_by uuid references public.profiles (id),
  add column evaluated_at timestamptz;

create or replace function public.internships_evaluation_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.final_score is distinct from old.final_score or new.final_evaluation is distinct from old.final_evaluation then
    new.evaluated_by := auth.uid();
    new.evaluated_at := now();
  end if;
  if new.completion_status = 'approved' and (new.final_score is null or coalesce(length(trim(new.final_evaluation)), 0) < 10) then
    raise exception 'Add the final evaluation (score and at least a sentence) before approving completion' using errcode = '23514';
  end if;
  if new.completion_status = 'approved' and old.completion_status is distinct from 'approved' then
    new.approved_by := auth.uid();
    new.approved_at := now();
    if new.status not in ('completed') then new.status := 'completed'; end if;
  end if;
  return new;
end $$;
create trigger internships_evaluation_guard before update on public.internships
  for each row execute function public.internships_evaluation_guard();

create table public.internship_updates (
  id                 bigint generated always as identity primary key,
  internship_id      uuid not null references public.internships (id) on delete cascade,
  progress_pct       int,
  status             text,
  completion_status  text,
  final_score        numeric(5,2),
  feedback           text,
  changed_by         uuid,
  changed_at         timestamptz not null default now()
);
create index internship_updates_idx on public.internship_updates (internship_id, changed_at desc);

create or replace function public.internships_track_updates()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.progress_pct is distinct from old.progress_pct or new.status is distinct from old.status
     or new.completion_status is distinct from old.completion_status or new.final_score is distinct from old.final_score
     or new.feedback is distinct from old.feedback then
    insert into public.internship_updates (internship_id, progress_pct, status, completion_status, final_score, feedback, changed_by)
    values (new.id, new.progress_pct, new.status, new.completion_status, new.final_score, new.feedback, auth.uid());
    if tg_op = 'UPDATE' then
      perform public.notify((select profile_id from public.students where id = new.student_id), 'internship_update',
        'Internship update: ' || new.title,
        case when new.completion_status = 'approved' and old.completion_status is distinct from 'approved' then 'Your internship completion has been approved.'
             else format('Progress %s%% · %s', new.progress_pct, replace(new.status, '_', ' ')) end,
        '/student/internship');
    end if;
  end if;
  return new;
end $$;
create trigger internships_track_updates after insert or update on public.internships
  for each row execute function public.internships_track_updates();

insert into public.internship_updates (internship_id, progress_pct, status, completion_status, final_score, feedback, changed_at)
select id, progress_pct, status, completion_status, final_score, feedback, updated_at from public.internships;

alter table public.internship_updates enable row level security;
create policy internship_updates_select on public.internship_updates for select to authenticated using (public.can_view_internship(internship_id));

create trigger internships_audit after insert or update or delete on public.internships
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- Placements
-- ---------------------------------------------------------------------
alter table public.placements drop constraint placements_status_check;
update public.placements set status = 'interviewed' where status = 'interviewing';
update public.placements set status = 'placed' where status = 'joined';
alter table public.placements add constraint placements_status_check check (status in
  ('preparing', 'applied', 'interview_scheduled', 'interviewed', 'selected', 'offer_received', 'rejected', 'placed', 'not_placed'));

alter table public.placements
  add column offer_status text not null default 'none' check (offer_status in ('none', 'offered', 'accepted', 'declined', 'withdrawn'));

alter table public.students
  add column resume_url text check (resume_url is null or resume_url ~* '^https?://[^\s]+$');

-- Students may edit their own resume link (students_guard lists the self-editable columns)
create or replace function public.students_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_service_call() or public.is_admin() then
    return new;
  end if;
  if old.profile_id is null and new.profile_id is not null
     and (to_jsonb(new) - array['profile_id','updated_at']) = (to_jsonb(old) - array['profile_id','updated_at'])
     and exists (select 1 from public.profiles p where p.id = new.profile_id and p.email = lower(new.email)) then
    return new;
  end if;
  if (to_jsonb(new) - array['phone','address','emergency_contact_name','emergency_contact_phone',
        'skills','portfolio_url','resume_path','resume_url','photo_path','updated_at'])
     is distinct from
     (to_jsonb(old) - array['phone','address','emergency_contact_name','emergency_contact_phone',
        'skills','portfolio_url','resume_path','resume_url','photo_path','updated_at']) then
    raise exception 'You can only update your contact details, skills, portfolio and resume' using errcode = '42501';
  end if;
  return new;
end $$;

drop function public.my_placements();
create function public.my_placements()
returns table (id uuid, company text, job_role text, status text, offer_status text, applied_on date, offer_details text, outcome text, updated_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.company, p.job_role, p.status, p.offer_status, p.applied_on, p.offer_details, p.outcome, p.updated_at
  from public.placements p where p.student_id = public.my_student_id() order by p.updated_at desc;
$$;
revoke execute on function public.my_placements() from public, anon;
grant execute on function public.my_placements() to authenticated;

-- ---------------------------------------------------------------------
-- Mock interviews (practice, run by trainers or admins)
-- ---------------------------------------------------------------------
create table public.mock_interviews (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.students (id),
  held_on       date not null,
  kind          text not null check (kind in ('technical', 'hr', 'behavioural', 'aptitude', 'portfolio', 'other')),
  score         int check (score between 0 and 10),
  feedback      text not null check (length(trim(feedback)) >= 10),
  strengths     text,
  improvements  text,
  conducted_by  uuid not null references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index mock_interviews_student_idx on public.mock_interviews (student_id, held_on desc);
create trigger mock_interviews_updated_at before update on public.mock_interviews for each row execute function public.set_updated_at();
create trigger mock_interviews_audit after insert or update or delete on public.mock_interviews for each row execute function public.audit_trigger();

alter table public.mock_interviews enable row level security;
create policy mock_interviews_select on public.mock_interviews for select to authenticated using (
  (select public.is_admin()) or student_id = (select public.my_student_id())
  or student_id = any ((select public.my_taught_student_ids())::uuid[]));
create policy mock_interviews_insert on public.mock_interviews for insert to authenticated with check (
  conducted_by = (select auth.uid())
  and ((select public.is_admin()) or student_id = any ((select public.my_taught_student_ids())::uuid[])));
create policy mock_interviews_update on public.mock_interviews for update to authenticated
  using ((select public.is_admin()) or conducted_by = (select auth.uid()))
  with check ((select public.is_admin()) or (conducted_by = (select auth.uid()) and student_id = any ((select public.my_taught_student_ids())::uuid[])));
create policy mock_interviews_delete on public.mock_interviews for delete to authenticated using ((select public.is_admin()));

create or replace function public.mock_interviews_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.notify((select profile_id from public.students where id = new.student_id), 'mock_interview',
    'Mock interview feedback', left(new.feedback, 200), '/student/placement');
  return new;
end $$;
create trigger mock_interviews_notify after insert on public.mock_interviews for each row execute function public.mock_interviews_notify();
