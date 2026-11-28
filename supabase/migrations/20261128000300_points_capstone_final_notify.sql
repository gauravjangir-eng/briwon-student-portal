-- =====================================================================
-- Points: capstone and final assessment rules, and student notifications
--
--  * Capstone approved: +15 (only after mentor approval). Before, the
--    capstone earned nothing.
--  * Final assessment passed: +10, replacing the general +5 "assessment
--    passed" for the final one (the certificate's key assessment).
--  * Every points change notifies the student in the app with the amount
--    and the reason (email is not configured yet).
-- =====================================================================

insert into public.points_rules (key, label, description, points, sort_order) values
  ('capstone_approved', 'Capstone project approved', 'Capstone approved by the mentor', 15, 95),
  ('final_assessment_passed', 'Final assessment passed', 'Final assessment result at or above the pass mark (instead of the general assessment rule)', 10, 105)
on conflict (key) do nothing;
insert into public.points_rules_history (key, version, points, enabled)
select key, version, points, enabled from public.points_rules where key in ('capstone_approved', 'final_assessment_passed');

-- Projects: mini-project or capstone, only once approved
create or replace function public.points_on_project_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.projects;
  v_rule text;
begin
  select * into p from public.projects where id = new.project_id;
  v_rule := case p.kind when 'mini' then 'mini_project_approved' when 'capstone' then 'capstone_approved' end;
  if v_rule is not null and new.status = 'approved' and coalesce(new.reviewed_at, now()) >= public.points_start() then
    perform public.points_award(new.student_id, v_rule, 'project_submission', new.id::text, p.title || ': approved');
  else
    perform public.points_reverse_source('project_submission', new.id::text, 'approval withdrawn');
  end if;
  return new;
end $$;

-- Assessments: the final assessment has its own rule
create or replace function public.points_sync_result(p_result uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.assessment_results;
  a public.assessments;
  v_rule text;
begin
  select * into r from public.assessment_results where id = p_result;
  if r.id is null then return; end if;
  select * into a from public.assessments where id = r.assessment_id;
  v_rule := case when a.is_final then 'final_assessment_passed' else 'assessment_passed' end;
  if a.status <> 'cancelled' and r.score * 100.0 / a.max_marks >= a.pass_pct and r.graded_at >= public.points_start() then
    -- If the assessment changed between final and not final, swap the rule
    perform public.points_reverse_source('assessment_result', r.id::text, 'assessment type changed', array[v_rule]);
    perform public.points_award(r.student_id, v_rule, 'assessment_result', r.id::text,
      a.title || case when a.is_final then ': final assessment passed' else ': passed' end);
  else
    perform public.points_reverse_source('assessment_result', r.id::text,
      case when a.status = 'cancelled' then 'assessment cancelled' else 'result changed to below the pass mark' end);
  end if;
end $$;

drop trigger points_on_assessment_change on public.assessments;
create trigger points_on_assessment_change after update of status, pass_pct, max_marks, is_final, assessment_type on public.assessments
  for each row execute function public.points_on_assessment_change();

-- In-app notification for every points change
create or replace function public.points_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_title text;
begin
  v_title := case
    when new.kind = 'reversal' then format('Points corrected: %s', case when new.points > 0 then '+' || new.points else new.points::text end)
    when new.points = 0 and new.requested_points < 0 then 'No points deducted (your balance is already 0)'
    when new.points > 0 then format('+%s points', new.points)
    else format('%s points', new.points) end;
  perform public.notify((select profile_id from public.students where id = new.student_id), 'points', v_title, left(new.reason, 200), '/student/points');
  return new;
end $$;
create trigger points_notify after insert on public.points_transactions
  for each row execute function public.points_notify();
