-- =====================================================================
-- Stage 5: projects and assessments
--  * projects: description and start date
--  * full history of project submissions and reviews
--  * assessments: description, instructions, status, "theory" type
--  * history of assessment grading
--  * certificate eligibility: mini-projects must be approved, not just submitted
-- =====================================================================

-- ---------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------
alter table public.projects
  add column description text,
  add column start_date date;
alter table public.projects add constraint projects_start_before_deadline
  check (start_date is null or start_date <= (deadline at time zone 'Asia/Kolkata')::date);

create table public.project_submission_history (
  id                   bigint generated always as identity primary key,
  submission_id        uuid not null references public.project_submissions (id) on delete cascade,
  student_id           uuid not null,
  event                text not null check (event in ('submitted', 'reviewed')),
  status               text not null,
  file_path            text,
  project_url          text,
  notes                text,
  marks                numeric(6,2),
  feedback             text,
  presentation_status  text,
  actor_id             uuid,
  recorded_at          timestamptz not null default now()
);
create index project_submission_history_sub_idx on public.project_submission_history (submission_id);

create or replace function public.project_submissions_history()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT'
     or new.submitted_at is distinct from old.submitted_at
     or new.status is distinct from old.status
     or new.marks is distinct from old.marks
     or new.feedback is distinct from old.feedback
     or new.presentation_status is distinct from old.presentation_status then
    insert into public.project_submission_history (submission_id, student_id, event, status, file_path, project_url, notes,
                                                   marks, feedback, presentation_status, actor_id)
    values (new.id, new.student_id,
            case when tg_op = 'INSERT' or new.submitted_at is distinct from old.submitted_at then 'submitted' else 'reviewed' end,
            new.status, new.file_path, new.project_url, new.notes, new.marks, new.feedback, new.presentation_status, auth.uid());
  end if;
  return new;
end $$;
create trigger project_submissions_history after insert or update on public.project_submissions
  for each row execute function public.project_submissions_history();

-- Existing submissions start their history now
insert into public.project_submission_history (submission_id, student_id, event, status, file_path, project_url, notes,
                                               marks, feedback, presentation_status, actor_id, recorded_at)
select id, student_id, 'submitted', status, file_path, project_url, notes, marks, feedback, presentation_status, null, submitted_at
from public.project_submissions;

alter table public.project_submission_history enable row level security;
create policy project_submission_history_select on public.project_submission_history for select to authenticated using (
  student_id = public.my_student_id()
  or exists (select 1 from public.project_submissions ps join public.projects p on p.id = ps.project_id
             where ps.id = submission_id and public.can_manage_batch(p.batch_id)));
-- written only by the trigger

-- ---------------------------------------------------------------------
-- Assessments
-- ---------------------------------------------------------------------
alter table public.assessments
  add column description text,
  add column instructions text,
  add column status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled'));

alter table public.assessments drop constraint assessments_assessment_type_check;
update public.assessments set assessment_type = 'theory' where assessment_type = 'mid_term';
alter table public.assessments add constraint assessments_assessment_type_check
  check (assessment_type in ('quiz', 'practical', 'theory', 'capstone_presentation', 'final'));

-- Past assessments that already have results count as completed
update public.assessments a set status = 'completed'
 where a.assessment_date < current_date and exists (select 1 from public.assessment_results r where r.assessment_id = a.id);

create table public.assessment_result_history (
  id             bigint generated always as identity primary key,
  result_id      uuid not null references public.assessment_results (id) on delete cascade,
  assessment_id  uuid not null,
  student_id     uuid not null,
  score          numeric(6,2) not null,
  feedback       text,
  graded_by      uuid,
  recorded_at    timestamptz not null default now()
);
create index assessment_result_history_result_idx on public.assessment_result_history (result_id);

create or replace function public.assessment_results_history()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.score is distinct from old.score or new.feedback is distinct from old.feedback then
    insert into public.assessment_result_history (result_id, assessment_id, student_id, score, feedback, graded_by)
    values (new.id, new.assessment_id, new.student_id, new.score, new.feedback, coalesce(auth.uid(), new.graded_by));
  end if;
  return new;
end $$;
create trigger assessment_results_history after insert or update on public.assessment_results
  for each row execute function public.assessment_results_history();

insert into public.assessment_result_history (result_id, assessment_id, student_id, score, feedback, graded_by, recorded_at)
select id, assessment_id, student_id, score, feedback, graded_by, graded_at from public.assessment_results;

alter table public.assessment_result_history enable row level security;
create policy assessment_result_history_select on public.assessment_result_history for select to authenticated using (
  student_id = public.my_student_id()
  or exists (select 1 from public.assessments a where a.id = assessment_id and public.can_manage_batch(a.batch_id)));

-- Grading a cancelled assessment makes no sense
create or replace function public.assessment_results_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select status from public.assessments where id = new.assessment_id) = 'cancelled' then
    raise exception 'This assessment was cancelled' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger assessment_results_guard before insert or update on public.assessment_results
  for each row execute function public.assessment_results_guard();

-- ---------------------------------------------------------------------
-- Certificate eligibility: mini-projects must be approved
-- (same function as before; only the mini-project count and wording change)
-- ---------------------------------------------------------------------
create or replace function public.certificate_eligibility(p_enrollment uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  e public.enrollments;
  st public.academy_settings;
  f public.fees;
  v_att jsonb;
  v_req int; v_on_time int; v_passing int; v_assign_avg numeric;
  v_missing_marks jsonb;
  v_mini int; v_mini_total int; v_cap_id uuid; v_cap_presentation text; v_cap_marks numeric; v_cap_max numeric; v_cap_pct numeric;
  v_proj_avg numeric;
  v_final_pct numeric;
  v_on_time_pct numeric;
  v_overall numeric;
  v_checks jsonb := '[]';
  v_all boolean := true;
  v_grade text;
  v_balance numeric;
begin
  select * into e from public.enrollments where id = p_enrollment;
  if e.id is null then raise exception 'Enrollment not found'; end if;
  if not (public.is_admin() or public.trainer_teaches_batch(e.batch_id) or e.student_id = public.my_student_id()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into st from public.academy_settings where id = 1;

  -- 1. Attendance
  v_att := public.attendance_summary(e.student_id, e.batch_id);

  -- 2 & 3. Required assignments
  select count(*),
         count(*) filter (where s.first_submitted_at is not null and (
              s.first_submitted_at <= a.deadline or
              (st.late_within_grace_counts and s.first_submitted_at <= a.deadline + make_interval(days => st.late_submission_grace_days)))),
         count(*) filter (where s.marks is not null and s.marks >= a.max_marks * st.min_assignment_score_pct / 100),
         coalesce(avg(coalesce(s.marks, 0) * 100.0 / a.max_marks), 0),
         coalesce(jsonb_agg(a.title) filter (where s.marks is null or s.marks < a.max_marks * st.min_assignment_score_pct / 100), '[]')
    into v_req, v_on_time, v_passing, v_assign_avg, v_missing_marks
    from public.assignments a
    left join public.submissions s on s.assignment_id = a.id and s.student_id = e.student_id
   where a.batch_id = e.batch_id and a.is_required and a.status = 'published';
  v_on_time_pct := case when v_req > 0 then round(v_on_time * 100.0 / v_req, 2) else 100 end;

  -- 4–6. Projects
  select count(distinct ps.project_id) into v_mini
    from public.project_submissions ps join public.projects p on p.id = ps.project_id
   where p.batch_id = e.batch_id and p.kind = 'mini' and ps.student_id = e.student_id and ps.status = 'approved';
  select count(*) into v_mini_total from public.projects where batch_id = e.batch_id and kind = 'mini';
  select ps.id, ps.presentation_status, ps.marks, p.max_marks into v_cap_id, v_cap_presentation, v_cap_marks, v_cap_max
    from public.project_submissions ps join public.projects p on p.id = ps.project_id
   where p.batch_id = e.batch_id and p.kind = 'capstone' and ps.student_id = e.student_id
   order by ps.marks desc nulls last limit 1;
  v_cap_pct := case when v_cap_marks is not null then round(v_cap_marks * 100.0 / v_cap_max, 2) end;
  select coalesce(avg(coalesce(ps.marks, 0) * 100.0 / p.max_marks), 0) into v_proj_avg
    from public.projects p
    left join public.project_submissions ps on ps.project_id = p.id and ps.student_id = e.student_id
   where p.batch_id = e.batch_id;

  -- 7. Final assessment (best final result in the batch)
  select max(r.score * 100.0 / a.max_marks) into v_final_pct
    from public.assessments a join public.assessment_results r on r.assessment_id = a.id
   where a.batch_id = e.batch_id and a.is_final and r.student_id = e.student_id;

  -- 8. Fees
  select * into f from public.fees where enrollment_id = e.id;
  v_balance := coalesce(f.total_amount - f.waived_amount - f.amount_paid, 0);

  v_checks := jsonb_build_array(
    jsonb_build_object('key', 'attendance', 'label', format('Attendance at least %s%%', st.min_attendance_pct::float),
      'met', (v_att ->> 'pct')::numeric >= st.min_attendance_pct, 'value', (v_att ->> 'pct')::numeric,
      'detail', format('%s%% attended', (v_att ->> 'pct'))),
    jsonb_build_object('key', 'assignments_on_time', 'label', format('At least %s%% of required assignments submitted on time', st.min_on_time_assignments_pct::float),
      'met', v_on_time_pct >= st.min_on_time_assignments_pct, 'value', v_on_time_pct,
      'detail', format('%s of %s on time', v_on_time, v_req)),
    jsonb_build_object('key', 'assignment_marks', 'label', format('Each required assignment scores at least %s%%', st.min_assignment_score_pct::float),
      'met', v_passing = v_req, 'value', v_passing,
      'detail', case when v_passing = v_req then format('%s of %s passed', v_passing, v_req)
                     else 'Below threshold or not graded: ' || (select string_agg(x, ', ') from jsonb_array_elements_text(v_missing_marks) x) end),
    jsonb_build_object('key', 'mini_projects', 'label', format('All %s mini-projects approved', st.required_mini_projects),
      'met', v_mini >= st.required_mini_projects, 'value', v_mini,
      'detail', format('%s of %s approved', v_mini, greatest(st.required_mini_projects, v_mini_total))),
    jsonb_build_object('key', 'capstone_presented', 'label', 'Capstone submitted and presented',
      'met', v_cap_id is not null and v_cap_presentation = 'completed',
      'detail', case when v_cap_id is null then 'Not submitted'
                     when v_cap_presentation = 'completed' then 'Submitted and presented'
                     else 'Submitted, presentation ' || replace(v_cap_presentation, '_', ' ') end),
    jsonb_build_object('key', 'capstone_score', 'label', format('Capstone score at least %s/100', st.min_capstone_score_pct::float),
      'met', coalesce(v_cap_pct, 0) >= st.min_capstone_score_pct, 'value', v_cap_pct,
      'detail', coalesce(v_cap_pct::text || '/100', 'Not graded')),
    jsonb_build_object('key', 'final_assessment', 'label', format('Final assessment at least %s%%', st.min_final_assessment_pct::float),
      'met', coalesce(v_final_pct, 0) >= st.min_final_assessment_pct, 'value', round(v_final_pct, 2),
      'detail', coalesce(round(v_final_pct, 2)::text || '%', 'No result yet')),
    jsonb_build_object('key', 'fees', 'label', 'Course fees cleared or officially waived',
      'met', f.id is not null and v_balance <= 0, 'value', v_balance,
      'detail', case when f.id is null then 'No fee record'
                     when v_balance <= 0 then initcap(replace(f.status, '_', ' '))
                     else format('Balance due: %s', v_balance) end)
  );
  select bool_and((c ->> 'met')::boolean) into v_all from jsonb_array_elements(v_checks) c;

  v_overall := round((v_assign_avg * st.weight_assignments + v_proj_avg * st.weight_projects
                      + coalesce(v_final_pct, 0) * st.weight_final_assessment) / 100, 2);
  v_grade := case when not v_all then 'Not Yet Complete'
                  when v_overall >= st.grade_distinction_pct then 'Distinction'
                  when v_overall >= st.grade_merit_pct then 'Merit'
                  when v_overall >= st.grade_pass_pct then 'Pass'
                  else 'Not Yet Complete' end;

  return jsonb_build_object(
    'enrollment_id', e.id, 'student_id', e.student_id, 'eligible', v_all and v_grade <> 'Not Yet Complete',
    'grade', v_grade, 'overall_pct', v_overall, 'checks', v_checks,
    'metrics', jsonb_build_object(
      'attendance', v_att, 'assignment_on_time_pct', v_on_time_pct, 'required_assignments', v_req,
      'assignment_avg_pct', round(v_assign_avg, 2), 'mini_projects_submitted', v_mini,
      'capstone_pct', v_cap_pct, 'project_avg_pct', round(v_proj_avg, 2),
      'final_assessment_pct', round(v_final_pct, 2), 'fee_status', f.status, 'fee_balance', v_balance),
    'computed_at', now());
end $$;
