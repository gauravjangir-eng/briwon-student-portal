-- =====================================================================
-- Student points and behaviour score
--
-- A ledger (points_transactions) is the only source of truth: the balance
-- is the sum of its rows, nothing is overwritten. Rows are only ever
-- added: a mistake is undone with a reversal row.
--
-- Points come from database events, never from page views or clicks:
--  * attendance  - once a session is finalised (marked completed, or 24 h
--                  after it ended); corrections re-evaluate it
--  * assignments - on submission (on time / late but accepted); approval;
--                  "missed" once the final allowed deadline has passed
--  * mini-projects - when approved
--  * assessments - when a passing result is recorded
--  * behaviour   - trainer bonus with a reason; deductions need an admin
--
-- Idempotency: every automatic row carries (rule, source type, source id),
-- and a unique index allows only one *active* (not reversed) row per
-- source, so repeating an event or refreshing a page cannot double it.
-- Each row stores the rule version and value used at the time.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Rules (admin-configurable) and their history
-- ---------------------------------------------------------------------
create table public.points_rules (
  key          text primary key,
  label        text not null,
  description  text,
  points       int not null check (points between -100 and 100),
  enabled      boolean not null default true,
  version      int not null default 1,
  sort_order   int not null default 0,
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now()
);

insert into public.points_rules (key, label, description, points, sort_order) values
  ('attendance_present', 'On-time attendance', 'Marked present for a class', 2, 10),
  ('attendance_late', 'Late attendance', 'Marked late for a class', -2, 20),
  ('attendance_absent', 'Unexcused absence', 'Absent (or never marked) when the class is finalised. Excused absences are never penalised.', -5, 30),
  ('late_streak', 'Every third late arrival', 'Extra deduction each time a student reaches 3, 6, 9… late arrivals in a batch', -3, 40),
  ('assignment_on_time', 'Assignment submitted on time', 'First submission on or before the deadline', 5, 50),
  ('assignment_late_ok', 'Assignment submitted late (accepted)', 'First submission after the deadline but still accepted', 2, 60),
  ('assignment_missed', 'Assignment not submitted', 'Nothing submitted by the final allowed deadline (once only, reversed if it is submitted later)', -3, 70),
  ('assignment_approved', 'Assignment approved', 'Approved by the trainer', 3, 80),
  ('mini_project_approved', 'Mini-project approved', 'Mini-project approved by the mentor', 10, 90),
  ('assessment_passed', 'Assessment passed', 'Result at or above the pass mark', 5, 100),
  ('behaviour_bonus', 'Behaviour / contribution bonus (maximum)', 'Largest bonus a trainer can give in one award, with a reason', 3, 110);

create table public.points_rules_history (
  id           bigint generated always as identity primary key,
  key          text not null references public.points_rules (key),
  version      int not null,
  points       int not null,
  enabled      boolean not null,
  changed_by   uuid,
  changed_at   timestamptz not null default now()
);

create or replace function public.points_rules_versioning()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.points is distinct from old.points or new.enabled is distinct from old.enabled then
    new.version := old.version + 1;
    new.updated_by := auth.uid();
    new.updated_at := now();
    insert into public.points_rules_history (key, version, points, enabled, changed_by)
    values (new.key, new.version, new.points, new.enabled, auth.uid());
  end if;
  if new.key is distinct from old.key then raise exception 'Rule keys cannot change'; end if;
  return new;
end $$;
create trigger points_rules_versioning before update on public.points_rules
  for each row execute function public.points_rules_versioning();

insert into public.points_rules_history (key, version, points, enabled) select key, version, points, enabled from public.points_rules;

alter table public.academy_settings
  add column points_allow_negative boolean not null default false,
  -- Points count activity from this moment on (no surprise back-dated penalties for
  -- existing records). An admin can move it earlier to include past activity.
  add column points_start_at timestamptz not null default now();

create or replace function public.points_start()
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select points_start_at from public.academy_settings where id = 1;
$$;

-- ---------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------
create table public.points_transactions (
  id                uuid primary key default gen_random_uuid(),
  student_id        uuid not null references public.students (id),
  points            int not null,                 -- applied to the balance
  requested_points  int not null,                 -- what the rule asked for (differs only when capped at 0)
  kind              text not null check (kind in ('rule', 'behaviour', 'manual', 'reversal')),
  rule_key          text references public.points_rules (key),
  rule_version      int,
  source_type       text not null check (source_type in ('attendance', 'late_streak', 'submission', 'assignment_missed',
                                                         'project_submission', 'assessment_result', 'behaviour', 'manual', 'reversal')),
  source_id         text not null,
  reason            text not null check (length(trim(reason)) >= 3),
  reverses_id       uuid unique references public.points_transactions (id),
  reversed_at       timestamptz,
  created_by        uuid references public.profiles (id),
  created_at        timestamptz not null default now(),
  check ((kind = 'reversal') = (reverses_id is not null))
);
create index points_transactions_student_idx on public.points_transactions (student_id, created_at desc);
-- One active (not reversed) automatic row per rule and source
create unique index points_transactions_one_active_rule
  on public.points_transactions (rule_key, source_type, source_id) where kind = 'rule' and reversed_at is null;
-- Behaviour awards and manual adjustments: one row per idempotency key
create unique index points_transactions_one_manual
  on public.points_transactions (source_type, source_id) where kind in ('behaviour', 'manual');

-- Append-only: only reversed_at may be set (once), by the points functions.
create or replace function public.points_transactions_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Points transactions cannot be deleted; reverse them instead'; end if;
  if (to_jsonb(new) - 'reversed_at') is distinct from (to_jsonb(old) - 'reversed_at') or old.reversed_at is not null then
    raise exception 'Points transactions cannot be edited; reverse them instead';
  end if;
  return new;
end $$;
create trigger points_transactions_guard before update or delete on public.points_transactions
  for each row execute function public.points_transactions_guard();

create trigger points_transactions_audit after insert or update on public.points_transactions
  for each row execute function public.audit_trigger();
create trigger points_rules_audit after update on public.points_rules
  for each row execute function public.audit_trigger();

-- Per-student totals (RLS of the ledger applies: security_invoker)
create view public.student_points_summary with (security_invoker = true) as
  select student_id,
         coalesce(sum(points), 0)::int as balance,
         coalesce(sum(points) filter (where points > 0 and kind <> 'reversal'), 0)::int as earned,
         coalesce(-sum(points) filter (where points < 0 and kind <> 'reversal'), 0)::int as deducted,
         coalesce(sum(points) filter (where kind = 'reversal'), 0)::int as corrections,
         count(*)::int as transactions
  from public.points_transactions group by student_id;

-- ---------------------------------------------------------------------
-- Core helpers (internal: not callable by users)
-- ---------------------------------------------------------------------
create or replace function public.points_balance(p_student uuid)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(points), 0)::int from public.points_transactions where student_id = p_student;
$$;

-- Insert a ledger row, capping deductions at a zero balance unless negatives are allowed.
create or replace function public.points_insert(p_student uuid, p_points int, p_kind text, p_rule text, p_version int,
                                                p_source_type text, p_source_id text, p_reason text, p_reverses uuid default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_apply int := p_points;
  v_balance int;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('points:' || p_student::text));
  if p_points < 0 and not (select points_allow_negative from public.academy_settings where id = 1) then
    v_balance := public.points_balance(p_student);
    v_apply := greatest(p_points, -greatest(v_balance, 0));
  end if;
  insert into public.points_transactions (student_id, points, requested_points, kind, rule_key, rule_version, source_type, source_id, reason, reverses_id, created_by)
  values (p_student, v_apply, p_points, p_kind, p_rule, p_version, p_source_type, p_source_id,
          p_reason || case when v_apply <> p_points then format(' (capped: balance cannot go below 0, %s instead of %s)', v_apply, p_points) else '' end,
          p_reverses, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Award a rule once per source. No-op if the rule is disabled or already active for this source.
create or replace function public.points_award(p_student uuid, p_rule text, p_source_type text, p_source_id text, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.points_rules;
begin
  select * into r from public.points_rules where key = p_rule;
  if r.key is null or not r.enabled or r.points = 0 then return; end if;
  if exists (select 1 from public.points_transactions where kind = 'rule' and reversed_at is null
             and rule_key = p_rule and source_type = p_source_type and source_id = p_source_id) then
    return;
  end if;
  perform public.points_insert(p_student, r.points, 'rule', r.key, r.version, p_source_type, p_source_id, p_reason);
exception when unique_violation then
  return; -- a concurrent call already awarded it
end $$;

-- Reverse one transaction (adds the opposite of what was applied).
create or replace function public.points_reverse_tx(p_tx uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.points_transactions;
begin
  select * into t from public.points_transactions where id = p_tx for update;
  if t.id is null or t.reversed_at is not null or t.kind = 'reversal' then return; end if;
  update public.points_transactions set reversed_at = now() where id = t.id;
  if t.points <> 0 then
    perform public.points_insert(t.student_id, -t.points, 'reversal', t.rule_key, t.rule_version, 'reversal', t.id::text,
                                 'Reversed: ' || p_reason, t.id);
  else
    insert into public.points_transactions (student_id, points, requested_points, kind, rule_key, rule_version, source_type, source_id, reason, reverses_id, created_by)
    values (t.student_id, 0, 0, 'reversal', t.rule_key, t.rule_version, 'reversal', t.id::text, 'Reversed: ' || p_reason, t.id, auth.uid());
  end if;
end $$;

-- Reverse active rule rows for a source, except the ones listed in p_keep.
create or replace function public.points_reverse_source(p_source_type text, p_source_id text, p_reason text, p_keep text[] default '{}')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t record;
begin
  for t in select id from public.points_transactions
           where kind = 'rule' and reversed_at is null and source_type = p_source_type and source_id = p_source_id
             and not (rule_key = any (p_keep))
  loop
    perform public.points_reverse_tx(t.id, p_reason);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------
alter table public.class_sessions add column points_finalized_at timestamptz;

-- Every third late arrival in a batch costs extra; recalculated whenever lates change.
create or replace function public.points_sync_late_streak(p_student uuid, p_batch uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_lates int;
  v_due int;
  n int;
  t record;
begin
  select count(*) into v_lates from public.points_transactions pt
   join public.class_sessions cs on cs.id::text = split_part(pt.source_id, ':', 1)
  where pt.kind = 'rule' and pt.reversed_at is null and pt.rule_key = 'attendance_late'
    and pt.source_type = 'attendance' and pt.student_id = p_student and cs.batch_id = p_batch;
  v_due := v_lates / 3;
  for n in 1 .. v_due loop
    perform public.points_award(p_student, 'late_streak', 'late_streak', p_batch::text || ':' || n,
                                format('%s late arrivals in this batch', n * 3));
  end loop;
  for t in select id from public.points_transactions
           where kind = 'rule' and reversed_at is null and rule_key = 'late_streak' and student_id = p_student
             and source_id like p_batch::text || ':%' and split_part(source_id, ':', 2)::int > v_due
  loop
    perform public.points_reverse_tx(t.id, 'late arrivals were corrected');
  end loop;
end $$;

-- Bring one student's points for one finalised session in line with their attendance.
create or replace function public.points_sync_attendance(p_session uuid, p_student uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.class_sessions;
  v_status text;
  v_rule text;
  v_src text := p_session::text || ':' || p_student::text;
begin
  select * into s from public.class_sessions where id = p_session;
  if s.id is null then return; end if;
  if s.status = 'cancelled' or s.points_finalized_at is null or s.starts_at < public.points_start() then
    perform public.points_reverse_source('attendance', v_src, 'class cancelled or not final');
  else
    select status into v_status from public.attendance where session_id = p_session and student_id = p_student;
    v_rule := case coalesce(v_status, 'absent')
                when 'present' then 'attendance_present'
                when 'late' then 'attendance_late'
                when 'absent' then 'attendance_absent'
                else null end;                                  -- excused: no points either way
    perform public.points_reverse_source('attendance', v_src, 'attendance changed to ' || coalesce(v_status, 'not marked'),
                                         case when v_rule is null then '{}'::text[] else array[v_rule] end);
    if v_rule is not null then
      perform public.points_award(p_student, v_rule, 'attendance', v_src,
        format('%s: %s (%s)', s.title, coalesce(v_status, 'not marked'), to_char(s.starts_at at time zone 'Asia/Kolkata', 'DD Mon YYYY')));
    end if;
  end if;
  perform public.points_sync_late_streak(p_student, s.batch_id);
end $$;

-- Finalise a session: everyone enrolled on that day gets their attendance points.
create or replace function public.points_finalize_session(p_session uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.class_sessions;
  r record;
begin
  select * into s from public.class_sessions where id = p_session;
  if s.id is null or s.status = 'cancelled' then return; end if;
  if s.points_finalized_at is null then
    update public.class_sessions set points_finalized_at = now() where id = s.id;
  end if;
  for r in
    select distinct e.student_id from public.enrollments e
    where e.batch_id = s.batch_id and e.status in ('active', 'completed')
      and e.enrolled_on <= (s.starts_at at time zone 'Asia/Kolkata')::date
    union
    select a.student_id from public.attendance a where a.session_id = s.id
  loop
    perform public.points_sync_attendance(s.id, r.student_id);
  end loop;
end $$;

create or replace function public.points_on_session_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform public.points_finalize_session(new.id);
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    for r in select distinct student_id from public.points_transactions
             where source_type = 'attendance' and source_id like new.id::text || ':%' and kind = 'rule' and reversed_at is null
    loop
      perform public.points_sync_attendance(new.id, r.student_id);
    end loop;
  end if;
  return new;
end $$;
create trigger points_on_session_change after update of status on public.class_sessions
  for each row execute function public.points_on_session_change();

create or replace function public.points_on_attendance_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_session uuid := coalesce(new.session_id, old.session_id);
begin
  if (select points_finalized_at from public.class_sessions where id = v_session) is not null then
    perform public.points_sync_attendance(v_session, coalesce(new.student_id, old.student_id));
  end if;
  return coalesce(new, old);
end $$;
create trigger points_on_attendance_change after insert or update of status or delete on public.attendance
  for each row execute function public.points_on_attendance_change();

-- ---------------------------------------------------------------------
-- Assignments
-- ---------------------------------------------------------------------
-- Final allowed deadline: the deadline, plus the grace period unless late work is not accepted.
create or replace function public.assignment_final_deadline(a public.assignments)
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select case when a.late_policy = 'none' then a.deadline
              else a.deadline + make_interval(days => (select late_submission_grace_days from public.academy_settings where id = 1)) end;
$$;

-- Timing points (on time / late) and approval points for one submission.
create or replace function public.points_sync_submission(p_submission uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.submissions;
  a public.assignments;
  v_timing text;
begin
  select * into s from public.submissions where id = p_submission;
  if s.id is null then return; end if;
  select * into a from public.assignments where id = s.assignment_id;
  if a.status <> 'published' or s.first_submitted_at is null or s.first_submitted_at < public.points_start() then
    perform public.points_reverse_source('submission', s.id::text, 'assignment withdrawn');
    return;
  end if;
  -- Uses the current deadline, so an extension removes a late result.
  v_timing := case when s.first_submitted_at <= a.deadline then 'assignment_on_time' else 'assignment_late_ok' end;
  perform public.points_reverse_source('submission', s.id::text,
    case when v_timing = 'assignment_on_time' then 'deadline changed: now on time' else 'deadline changed: now late' end,
    array[v_timing, 'assignment_approved']);
  perform public.points_award(s.student_id, v_timing, 'submission', s.id::text,
    format('%s: submitted %s', a.title, case when v_timing = 'assignment_on_time' then 'on time' else 'late (accepted)' end));
  if s.status = 'approved' and coalesce(s.reviewed_at, now()) >= public.points_start() then
    perform public.points_award(s.student_id, 'assignment_approved', 'submission', s.id::text, a.title || ': approved');
  else
    perform public.points_reverse_source('submission', s.id::text, 'approval withdrawn', array['assignment_on_time', 'assignment_late_ok']);
  end if;
  -- Submitted after all: undo a "missed" penalty
  perform public.points_reverse_source('assignment_missed', a.id::text || ':' || s.student_id::text, 'work was submitted');
end $$;

create or replace function public.points_on_submission_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.points_sync_submission(new.id);
  return new;
end $$;
create trigger points_on_submission_change after insert or update of status, first_submitted_at on public.submissions
  for each row execute function public.points_on_submission_change();

-- "Missed" penalty, once per assignment and student, only after the final allowed deadline.
create or replace function public.points_sync_missed(p_assignment uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.assignments;
  r record;
  n int := 0;
  v_final timestamptz;
begin
  select * into a from public.assignments where id = p_assignment;
  if a.id is null then return 0; end if;
  v_final := public.assignment_final_deadline(a);
  for r in
    select e.student_id,
           exists (select 1 from public.submissions s where s.assignment_id = a.id and s.student_id = e.student_id and s.first_submitted_at is not null) as submitted
    from public.enrollments e
    where e.batch_id = a.batch_id and e.status in ('active', 'completed')
      and e.enrolled_on <= (a.deadline at time zone 'Asia/Kolkata')::date
  loop
    if a.status = 'published' and a.is_required and now() > v_final and not r.submitted and a.deadline >= public.points_start() then
      perform public.points_award(r.student_id, 'assignment_missed', 'assignment_missed', a.id::text || ':' || r.student_id::text,
                                  a.title || ': not submitted by the final deadline');
      n := n + 1;
    else
      perform public.points_reverse_source('assignment_missed', a.id::text || ':' || r.student_id::text,
                                           case when r.submitted then 'work was submitted' else 'deadline extended or assignment withdrawn' end);
    end if;
  end loop;
  return n;
end $$;

create or replace function public.points_on_assignment_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select id from public.submissions where assignment_id = new.id loop
    perform public.points_sync_submission(r.id);
  end loop;
  perform public.points_sync_missed(new.id);
  return new;
end $$;
create trigger points_on_assignment_change after update of deadline, late_policy, status, is_required on public.assignments
  for each row execute function public.points_on_assignment_change();

-- ---------------------------------------------------------------------
-- Mini-projects: only on approval
-- ---------------------------------------------------------------------
create or replace function public.points_on_project_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.projects;
begin
  select * into p from public.projects where id = new.project_id;
  if p.kind = 'mini' and new.status = 'approved' and coalesce(new.reviewed_at, now()) >= public.points_start() then
    perform public.points_award(new.student_id, 'mini_project_approved', 'project_submission', new.id::text, p.title || ': approved');
  else
    perform public.points_reverse_source('project_submission', new.id::text, 'approval withdrawn');
  end if;
  return new;
end $$;
create trigger points_on_project_change after insert or update of status on public.project_submissions
  for each row execute function public.points_on_project_change();

-- ---------------------------------------------------------------------
-- Assessments: when a passing result is recorded (and the assessment is not cancelled)
-- ---------------------------------------------------------------------
create or replace function public.points_sync_result(p_result uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.assessment_results;
  a public.assessments;
begin
  select * into r from public.assessment_results where id = p_result;
  if r.id is null then return; end if;
  select * into a from public.assessments where id = r.assessment_id;
  if a.status <> 'cancelled' and r.score * 100.0 / a.max_marks >= a.pass_pct and r.graded_at >= public.points_start() then
    perform public.points_award(r.student_id, 'assessment_passed', 'assessment_result', r.id::text, a.title || ': passed');
  else
    perform public.points_reverse_source('assessment_result', r.id::text,
      case when a.status = 'cancelled' then 'assessment cancelled' else 'result changed to below the pass mark' end);
  end if;
end $$;

create or replace function public.points_on_result_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.points_sync_result(new.id);
  return new;
end $$;
create trigger points_on_result_change after insert or update of score on public.assessment_results
  for each row execute function public.points_on_result_change();

create or replace function public.points_on_assessment_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select id from public.assessment_results where assessment_id = new.id loop
    perform public.points_sync_result(r.id);
  end loop;
  return new;
end $$;
create trigger points_on_assessment_change after update of status, pass_pct, max_marks on public.assessments
  for each row execute function public.points_on_assessment_change();

-- ---------------------------------------------------------------------
-- Behaviour and manual adjustments
-- ---------------------------------------------------------------------
create table public.points_requests (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.students (id),
  points        int not null check (points < 0 and points >= -20),
  reason        text not null check (length(trim(reason)) >= 5),
  requested_by  uuid not null references public.profiles (id),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by   uuid references public.profiles (id),
  reviewed_at   timestamptz,
  review_note   text,
  transaction_id uuid references public.points_transactions (id),
  created_at    timestamptz not null default now()
);
create trigger points_requests_audit after insert or update on public.points_requests
  for each row execute function public.audit_trigger();

-- Trainer (for their own students) or admin: bonus of 1..max with a reason.
create or replace function public.points_award_behaviour(p_student uuid, p_points int, p_reason text, p_key uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.points_rules;
  v_id uuid;
begin
  if not ((select public.is_admin()) or p_student = any (public.my_taught_student_ids())) then
    raise exception 'You can only award points to your own students' using errcode = '42501';
  end if;
  select * into r from public.points_rules where key = 'behaviour_bonus';
  if not r.enabled then raise exception 'Behaviour bonuses are turned off'; end if;
  if p_points < 1 or p_points > r.points then raise exception 'A bonus must be between 1 and % points', r.points; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Give a reason (5+ characters)'; end if;
  select id into v_id from public.points_transactions where source_type = 'behaviour' and source_id = p_key::text;
  if v_id is not null then return v_id; end if;   -- same form submitted twice
  return public.points_insert(p_student, p_points, 'behaviour', r.key, r.version, 'behaviour', p_key::text, trim(p_reason));
end $$;

-- Trainer or admin: ask for a deduction; an admin approves it.
create or replace function public.points_request_deduction(p_student uuid, p_points int, p_reason text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not ((select public.is_admin()) or p_student = any (public.my_taught_student_ids())) then
    raise exception 'You can only request deductions for your own students' using errcode = '42501';
  end if;
  if p_points >= 0 or p_points < -20 then raise exception 'A deduction must be between -1 and -20 points'; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Give a reason (5+ characters)'; end if;
  if exists (select 1 from public.points_requests where student_id = p_student and status = 'pending'
             and points = p_points and reason = trim(p_reason) and requested_by = auth.uid()) then
    raise exception 'This request is already waiting for review';
  end if;
  insert into public.points_requests (student_id, points, reason, requested_by)
  values (p_student, p_points, trim(p_reason), auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.points_review_request(p_request uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q public.points_requests;
  v_tx uuid;
begin
  perform public.assert_admin();
  select * into q from public.points_requests where id = p_request for update;
  if q.id is null or q.status <> 'pending' then raise exception 'This request has already been reviewed'; end if;
  if p_approve then
    v_tx := public.points_insert(q.student_id, q.points, 'manual', null, null, 'manual', 'request:' || q.id::text,
                                 'Deduction: ' || q.reason);
  end if;
  update public.points_requests set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), ''), transaction_id = v_tx
   where id = q.id;
end $$;

-- Admin: correct a mistake in either direction, with a reason.
create or replace function public.points_adjust(p_student uuid, p_points int, p_reason text, p_key uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform public.assert_admin();
  if p_points = 0 or abs(p_points) > 100 then raise exception 'An adjustment must be between -100 and 100 points (not 0)'; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Give a reason (5+ characters)'; end if;
  select id into v_id from public.points_transactions where source_type = 'manual' and source_id = p_key::text;
  if v_id is not null then return v_id; end if;
  return public.points_insert(p_student, p_points, 'manual', null, null, 'manual', p_key::text, 'Adjustment: ' || trim(p_reason));
end $$;

-- Admin: reverse any transaction, with a reason.
create or replace function public.points_admin_reverse(p_tx uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.assert_admin();
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Give a reason (5+ characters)'; end if;
  if exists (select 1 from public.points_transactions where id = p_tx and (reversed_at is not null or kind = 'reversal')) then
    raise exception 'This transaction is already reversed (or is itself a reversal)';
  end if;
  perform public.points_reverse_tx(p_tx, trim(p_reason));
end $$;

-- Daily job: finalise sessions that ended over 24 hours ago, and apply "missed" penalties.
create or replace function public.run_points_jobs()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  v_sessions int := 0;
  v_missed int := 0;
begin
  if not ((select public.is_admin()) or public.is_service_call()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  for r in select id from public.class_sessions
           where points_finalized_at is null and status <> 'cancelled' and ends_at < now() - interval '24 hours'
             and starts_at >= public.points_start()
  loop
    perform public.points_finalize_session(r.id);
    v_sessions := v_sessions + 1;
  end loop;
  for r in select a.id from public.assignments a
           where a.status = 'published' and public.assignment_final_deadline(a) < now()
             and public.assignment_final_deadline(a) > now() - interval '60 days'
  loop
    v_missed := v_missed + public.points_sync_missed(r.id);
  end loop;
  return jsonb_build_object('sessions_finalized', v_sessions, 'missed_checked', v_missed);
end $$;

-- Internal helpers are not callable from the API
revoke execute on function public.points_insert(uuid, int, text, text, int, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.points_award(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.points_reverse_tx(uuid, text) from public, anon, authenticated;
revoke execute on function public.points_reverse_source(text, text, text, text[]) from public, anon, authenticated;
revoke execute on function public.points_sync_late_streak(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.points_sync_attendance(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.points_finalize_session(uuid) from public, anon, authenticated;
revoke execute on function public.points_sync_submission(uuid) from public, anon, authenticated;
revoke execute on function public.points_sync_missed(uuid) from public, anon, authenticated;
revoke execute on function public.points_sync_result(uuid) from public, anon, authenticated;
revoke execute on function public.points_balance(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.points_rules enable row level security;
alter table public.points_rules_history enable row level security;
alter table public.points_transactions enable row level security;
alter table public.points_requests enable row level security;

create policy points_rules_select on public.points_rules for select to authenticated using (true);
create policy points_rules_update on public.points_rules for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy points_rules_history_select on public.points_rules_history for select to authenticated using ((select public.is_admin()));

create policy points_transactions_select on public.points_transactions for select to authenticated using (
  (select public.is_admin())
  or student_id = (select public.my_student_id())
  or student_id = any ((select public.my_taught_student_ids())::uuid[]));
-- no insert/update/delete policies: only the functions above write the ledger

create policy points_requests_select on public.points_requests for select to authenticated using (
  (select public.is_admin()) or requested_by = (select auth.uid()));
