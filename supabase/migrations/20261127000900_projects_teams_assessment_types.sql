-- =====================================================================
-- Projects: named mentor and team projects. Assessments: a type.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Project mentor (must teach the batch, so existing batch-based access
-- rules already let them review)
-- ---------------------------------------------------------------------
alter table public.projects
  add column mentor_id uuid references public.trainers (id) on delete set null,
  add column is_team boolean not null default false;

create or replace function public.projects_mentor_check()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.mentor_id is not null and not exists (
    select 1 from public.batch_trainers where batch_id = new.batch_id and trainer_id = new.mentor_id) then
    raise exception 'The mentor must be a trainer assigned to this batch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger projects_mentor_check before insert or update of mentor_id, batch_id on public.projects
  for each row execute function public.projects_mentor_check();

-- ---------------------------------------------------------------------
-- Teams. A student is in at most one team per project.
-- ---------------------------------------------------------------------
create table public.project_teams (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  created_at  timestamptz not null default now(),
  unique (project_id, name),
  unique (id, project_id)
);

create table public.project_team_members (
  team_id     uuid not null,
  project_id  uuid not null,
  student_id  uuid not null references public.students (id),
  added_at    timestamptz not null default now(),
  primary key (team_id, student_id),
  unique (project_id, student_id),
  foreign key (team_id, project_id) references public.project_teams (id, project_id) on delete cascade
);
create index project_team_members_student_idx on public.project_team_members (student_id);

create or replace function public.project_team_member_check()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_batch uuid;
begin
  select batch_id into v_batch from public.projects where id = new.project_id;
  if not public.student_in_batch(new.student_id, v_batch) then
    raise exception 'Student is not enrolled in this batch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger project_team_member_check before insert or update on public.project_team_members
  for each row execute function public.project_team_member_check();

alter table public.project_teams enable row level security;
alter table public.project_team_members enable row level security;

create policy project_teams_select on public.project_teams for select to authenticated using (
  exists (select 1 from public.projects p where p.id = project_id
          and (public.can_manage_batch(p.batch_id) or public.student_in_batch(public.my_student_id(), p.batch_id))));
create policy project_teams_write on public.project_teams for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and public.can_manage_batch(p.batch_id)))
  with check (exists (select 1 from public.projects p where p.id = project_id and public.can_manage_batch(p.batch_id)));

-- Staff see all members; a student sees only their own membership rows.
-- Teammates' names come from my_project_team() below.
create policy project_team_members_select on public.project_team_members for select to authenticated using (
  student_id = public.my_student_id()
  or exists (select 1 from public.projects p where p.id = project_id and public.can_manage_batch(p.batch_id)));
create policy project_team_members_write on public.project_team_members for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and public.can_manage_batch(p.batch_id)))
  with check (exists (select 1 from public.projects p where p.id = project_id and public.can_manage_batch(p.batch_id)));

-- The signed-in student's team for a project: team name and member names only.
create or replace function public.my_project_team(p_project uuid)
returns table (team_name text, full_name text, student_code text, is_me boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.name, s.full_name, s.student_code, s.id = public.my_student_id()
  from public.project_team_members me
  join public.project_teams t on t.id = me.team_id
  join public.project_team_members m on m.team_id = t.id
  join public.students s on s.id = m.student_id
  where me.project_id = p_project and me.student_id = public.my_student_id()
  order by s.full_name;
$$;
revoke execute on function public.my_project_team(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- Team submissions: one member submits for the whole team; a review of
-- a team project applies to every member's submission.
-- ---------------------------------------------------------------------
create or replace function public.submit_project(p_project uuid, p_file_path text, p_url text, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student uuid := public.my_student_id();
  p public.projects;
  v_team uuid;
  v_members uuid[];
  v_id uuid;
  m uuid;
begin
  if v_student is null then raise exception 'Only students can submit projects' using errcode = '42501'; end if;
  select * into p from public.projects where id = p_project;
  if p.id is null or not public.student_in_batch(v_student, p.batch_id) then raise exception 'Project not found'; end if;
  if p_file_path is null and coalesce(trim(p_url), '') = '' then raise exception 'Add a file or a project link'; end if;
  if p_file_path is not null and p_file_path not like v_student::text || '/%' then raise exception 'Invalid file reference'; end if;
  if p_url is not null and p_url !~* '^https?://' then raise exception 'Links must start with http:// or https://'; end if;

  if p.is_team then
    select team_id into v_team from public.project_team_members where project_id = p.id and student_id = v_student;
    if v_team is null then raise exception 'You have not been added to a team for this project yet. Ask your trainer.'; end if;
    select array_agg(student_id) into v_members from public.project_team_members where team_id = v_team;
  else
    v_members := array[v_student];
  end if;

  if exists (select 1 from public.project_submissions where project_id = p.id and student_id = any (v_members)
             and status in ('approved', 'under_review')) then
    raise exception 'This project is already under review or approved';
  end if;

  foreach m in array v_members loop
    insert into public.project_submissions (project_id, student_id, file_path, project_url, notes, presentation_status)
    values (p.id, m, p_file_path, p_url, p_notes, case when p.requires_presentation or p.kind = 'capstone' then 'pending' else 'not_required' end)
    on conflict (project_id, student_id) do update
      set file_path = excluded.file_path, project_url = excluded.project_url, notes = excluded.notes,
          submitted_at = now(), status = 'submitted';
  end loop;
  select id into v_id from public.project_submissions where project_id = p.id and student_id = v_student;
  return v_id;
end $$;

create or replace function public.review_project(p_submission uuid, p_decision text, p_marks numeric, p_feedback text,
                                                 p_presentation_status text default null, p_presentation_at timestamptz default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ps public.project_submissions;
  p public.projects;
  r record;
begin
  select * into ps from public.project_submissions where id = p_submission for update;
  select * into p from public.projects where id = ps.project_id;
  if ps.id is null or not public.can_manage_batch(p.batch_id) then
    raise exception 'You cannot review this project' using errcode = '42501';
  end if;
  if p_decision not in ('under_review', 'approved', 'revision_required') then raise exception 'Invalid decision'; end if;
  if p_marks is not null and (p_marks < 0 or p_marks > p.max_marks) then raise exception 'Marks must be between 0 and %', p.max_marks; end if;
  if p_presentation_status is not null and p_presentation_status not in ('not_required', 'pending', 'scheduled', 'completed') then
    raise exception 'Invalid presentation status';
  end if;
  for r in
    select s.id, s.student_id from public.project_submissions s
    where s.id = ps.id
       or (p.is_team and s.project_id = p.id and s.student_id in (
             select m.student_id from public.project_team_members m
             where m.team_id = (select team_id from public.project_team_members where project_id = p.id and student_id = ps.student_id)))
  loop
    update public.project_submissions
       set status = p_decision, marks = coalesce(p_marks, marks), feedback = coalesce(p_feedback, feedback),
           presentation_status = coalesce(p_presentation_status, presentation_status),
           presentation_at = coalesce(p_presentation_at, presentation_at),
           reviewed_by = auth.uid(), reviewed_at = now()
     where id = r.id;
    perform public.notify((select profile_id from public.students where id = r.student_id), 'project_feedback',
      'Project update: ' || p.title, left(p_feedback, 200), '/student/projects');
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Assessment type. The "final" type is the one certificate eligibility uses.
-- ---------------------------------------------------------------------
alter table public.assessments
  add column assessment_type text not null default 'quiz'
  check (assessment_type in ('quiz', 'mid_term', 'practical', 'capstone_presentation', 'final'));
update public.assessments set assessment_type = 'final' where is_final;
alter table public.assessments add constraint assessments_final_type check (is_final = (assessment_type = 'final'));
