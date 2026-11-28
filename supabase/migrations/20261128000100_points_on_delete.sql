-- =====================================================================
-- Points: reverse points when the record that earned them is deleted.
-- Deleting an assessment (and its results), an assignment (and its
-- submissions), a project or a class session used to leave the points
-- in place. Each deletion now adds reversal rows, like any other change.
-- =====================================================================

create or replace function public.points_reverse_like(p_source_type text, p_pattern text, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t record;
begin
  for t in select id from public.points_transactions
           where kind = 'rule' and reversed_at is null and source_type = p_source_type and source_id like p_pattern
  loop
    perform public.points_reverse_tx(t.id, p_reason);
  end loop;
end $$;
revoke execute on function public.points_reverse_like(text, text, text) from public, anon, authenticated;

create or replace function public.points_on_source_delete()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  case tg_table_name
    when 'assessment_results' then
      perform public.points_reverse_source('assessment_result', old.id::text, 'assessment result deleted');
    when 'submissions' then
      perform public.points_reverse_source('submission', old.id::text, 'submission deleted');
    when 'project_submissions' then
      perform public.points_reverse_source('project_submission', old.id::text, 'project submission deleted');
    when 'assignments' then
      perform public.points_reverse_like('assignment_missed', old.id::text || ':%', 'assignment deleted');
    when 'class_sessions' then
      perform public.points_reverse_like('attendance', old.id::text || ':%', 'class deleted');
  end case;
  return old;
end $$;

create trigger points_on_result_delete before delete on public.assessment_results
  for each row execute function public.points_on_source_delete();
create trigger points_on_submission_delete before delete on public.submissions
  for each row execute function public.points_on_source_delete();
create trigger points_on_project_submission_delete before delete on public.project_submissions
  for each row execute function public.points_on_source_delete();
create trigger points_on_assignment_delete before delete on public.assignments
  for each row execute function public.points_on_source_delete();
create trigger points_on_session_delete before delete on public.class_sessions
  for each row execute function public.points_on_source_delete();
