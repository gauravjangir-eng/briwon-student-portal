-- A project resubmission without a new file keeps the file already
-- submitted (an earlier upload is often still the right one, and the
-- history keeps every version anyway).
create or replace function public.submit_project(p_project uuid, p_file_path text, p_url text, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student uuid := public.my_student_id();
  p public.projects;
  v_team uuid;
  v_members uuid[];
  v_id uuid;
  v_prev_file text;
  m uuid;
begin
  if v_student is null then raise exception 'Only students can submit projects' using errcode = '42501'; end if;
  select * into p from public.projects where id = p_project;
  if p.id is null or not public.student_in_batch(v_student, p.batch_id) then raise exception 'Project not found'; end if;
  if p_file_path is not null and p_file_path not like v_student::text || '/%' then raise exception 'Invalid file reference'; end if;
  if p_url is not null and p_url !~* '^https?://' then raise exception 'Links must start with http:// or https://'; end if;

  if p.is_team then
    select team_id into v_team from public.project_team_members where project_id = p.id and student_id = v_student;
    if v_team is null then raise exception 'You have not been added to a team for this project yet. Ask your trainer.'; end if;
    select array_agg(student_id) into v_members from public.project_team_members where team_id = v_team;
  else
    v_members := array[v_student];
  end if;

  select file_path into v_prev_file from public.project_submissions where project_id = p.id and student_id = v_student;
  if p_file_path is null and v_prev_file is null and coalesce(trim(p_url), '') = '' then
    raise exception 'Add a file or a project link';
  end if;

  if exists (select 1 from public.project_submissions where project_id = p.id and student_id = any (v_members)
             and status in ('approved', 'under_review')) then
    raise exception 'This project is already under review or approved';
  end if;

  foreach m in array v_members loop
    insert into public.project_submissions (project_id, student_id, file_path, project_url, notes, presentation_status)
    values (p.id, m, coalesce(p_file_path, v_prev_file), p_url, p_notes,
            case when p.requires_presentation or p.kind = 'capstone' then 'pending' else 'not_required' end)
    on conflict (project_id, student_id) do update
      set file_path = coalesce(excluded.file_path, public.project_submissions.file_path), project_url = excluded.project_url,
          notes = excluded.notes, submitted_at = now(), status = 'submitted';
  end loop;
  select id into v_id from public.project_submissions where project_id = p.id and student_id = v_student;
  return v_id;
end $$;
