-- =====================================================================
-- Briwon Academy · step1-SAFE · C. Online examination system
--
-- WHAT IT DOES: only ADDS 5 new tables (question bank, exams, exam paper,
-- attempts, answers), their security rules (RLS), functions, and one pg_cron
-- job that submits attempts whose time ran out (every minute). It does NOT
-- change or delete any existing data. Existing "Assessments" stay as they are.
-- Runs in ONE transaction: if anything fails, nothing is changed. Safe to run twice.
--
-- HOW: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Then run step2-check-READONLY.sql and send me the result.
-- =====================================================================
begin;
-- =====================================================================
-- C. Online examination system (new tables; additive)
--
--   exam_questions_bank  course question bank: MCQ (one or more correct) or descriptive
--   exams                timed test for one batch (course test or module test)
--   exam_paper           the questions picked for an exam (marks snapshot)
--   exam_attempts        one row per attempt; deadline fixed by the SERVER at start
--   exam_answers         saved answers (auto-save), auto marks for MCQ, mentor marks
--
-- Rules enforced in the database (never by the browser):
--   * only published exams, only inside the open window, only students of the batch
--   * attempt limit; one attempt in progress at a time
--   * deadline = min(start + duration, closes_at); saving after it is refused
--   * MCQ marked automatically on submit (all-or-nothing per question);
--     descriptive answers wait for a mentor; totals computed in SQL
--   * correct answers never leave the database for students (students have no
--     read access to the bank, the paper, attempts or answers; they use RPCs
--     that strip answers and hide marks until results are released)
-- No proctoring or cheating detection is implemented or claimed.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.exam_questions_bank (
  id              uuid primary key default gen_random_uuid(),
  course_id       uuid not null references public.courses (id) on delete cascade,
  module_id       uuid references public.modules (id) on delete set null,
  kind            text not null check (kind in ('mcq', 'descriptive')),
  prompt          text not null check (length(trim(prompt)) between 5 and 4000),
  options         jsonb,          -- MCQ: ["A text", "B text", ...] (2–8)
  correct_options int[],          -- MCQ: 0-based indexes of correct options
  marks           numeric(6,2) not null default 1 check (marks > 0 and marks <= 100),
  explanation     text check (explanation is null or length(explanation) <= 2000),
  status          text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (
    (kind = 'descriptive' and options is null and correct_options is null)
    or (kind = 'mcq' and options is not null and jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 8
        and correct_options is not null and cardinality(correct_options) >= 1)
  )
);
create index if not exists exam_questions_bank_course_idx on public.exam_questions_bank (course_id, status);

create table if not exists public.exams (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (length(trim(title)) between 3 and 150),
  instructions    text check (instructions is null or length(instructions) <= 5000),
  batch_id        uuid not null references public.batches (id) on delete cascade,
  module_id       uuid references public.modules (id) on delete set null,  -- null = course test
  duration_min    int not null check (duration_min between 5 and 600),
  opens_at        timestamptz not null,
  closes_at       timestamptz not null,
  max_attempts    int not null default 1 check (max_attempts between 1 and 10),
  pass_pct        numeric(5,2) not null default 40 check (pass_pct between 0 and 100),
  shuffle_questions boolean not null default false,
  results_mode    text not null default 'auto' check (results_mode in ('auto', 'manual')),
  status          text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  results_released_at timestamptz,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index if not exists exams_batch_idx on public.exams (batch_id, opens_at);

create table if not exists public.exam_paper (
  exam_id      uuid not null references public.exams (id) on delete cascade,
  question_id  uuid not null references public.exam_questions_bank (id),
  position     int not null default 1,
  marks        numeric(6,2) not null check (marks > 0),
  primary key (exam_id, question_id)
);

create table if not exists public.exam_attempts (
  id                uuid primary key default gen_random_uuid(),
  exam_id           uuid not null references public.exams (id) on delete cascade,
  student_id        uuid not null references public.students (id),
  attempt_no        int not null,
  started_at        timestamptz not null default now(),
  deadline_at       timestamptz not null,
  submitted_at      timestamptz,
  status            text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'evaluated')),
  auto_submitted    boolean not null default false,
  question_order    uuid[] not null default '{}',
  mcq_score         numeric(8,2),
  descriptive_score numeric(8,2),
  total_score       numeric(8,2),
  max_score         numeric(8,2),
  feedback          text check (feedback is null or length(feedback) <= 2000),
  evaluated_by      uuid references public.profiles (id),
  evaluated_at      timestamptz,
  unique (exam_id, student_id, attempt_no)
);
create unique index if not exists exam_attempts_one_open on public.exam_attempts (exam_id, student_id) where status = 'in_progress';
create index if not exists exam_attempts_deadline_idx on public.exam_attempts (deadline_at) where status = 'in_progress';

create table if not exists public.exam_answers (
  attempt_id       uuid not null references public.exam_attempts (id) on delete cascade,
  question_id      uuid not null references public.exam_questions_bank (id),
  selected_options int[],
  answer_text      text check (answer_text is null or length(answer_text) <= 10000),
  saved_at         timestamptz not null default now(),
  auto_marks       numeric(6,2),
  awarded_marks    numeric(6,2),
  grader_feedback  text check (grader_feedback is null or length(grader_feedback) <= 2000),
  graded_by        uuid references public.profiles (id),
  graded_at        timestamptz,
  primary key (attempt_id, question_id)
);

alter table public.exam_questions_bank enable row level security;
alter table public.exams enable row level security;
alter table public.exam_paper enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
grant select, insert, update, delete on public.exam_questions_bank, public.exams, public.exam_paper to authenticated;
grant select on public.exam_attempts, public.exam_answers to authenticated;
grant all on public.exam_questions_bank, public.exams, public.exam_paper, public.exam_attempts, public.exam_answers to service_role;

-- Staff of a course = admin or mentor of any batch of the course.
create or replace function public.can_manage_course(p_course uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_admin() or exists (
    select 1 from public.batch_trainers bt join public.batches b on b.id = bt.batch_id
    where b.course_id = p_course and bt.trainer_id = public.my_trainer_id());
$$;
grant execute on function public.can_manage_course(uuid) to authenticated;

drop policy if exists exam_bank_staff on public.exam_questions_bank;
create policy exam_bank_staff on public.exam_questions_bank for all to authenticated
  using (public.can_manage_course(course_id)) with check (public.can_manage_course(course_id));

drop policy if exists exams_select on public.exams;
create policy exams_select on public.exams for select to authenticated using (
  public.can_manage_batch(batch_id)
  or (status <> 'draft' and public.student_in_batch(public.my_student_id(), batch_id)));
drop policy if exists exams_write on public.exams;
create policy exams_write on public.exams for all to authenticated
  using (public.can_manage_batch(batch_id)) with check (public.can_manage_batch(batch_id));

drop policy if exists exam_paper_staff on public.exam_paper;
create policy exam_paper_staff on public.exam_paper for all to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and public.can_manage_batch(e.batch_id)))
  with check (exists (select 1 from public.exams e where e.id = exam_id and public.can_manage_batch(e.batch_id)));

drop policy if exists exam_attempts_staff on public.exam_attempts;
create policy exam_attempts_staff on public.exam_attempts for select to authenticated using (
  exists (select 1 from public.exams e where e.id = exam_id and public.can_manage_batch(e.batch_id)));
drop policy if exists exam_answers_staff on public.exam_answers;
create policy exam_answers_staff on public.exam_answers for select to authenticated using (
  exists (select 1 from public.exam_attempts a join public.exams e on e.id = a.exam_id
          where a.id = attempt_id and public.can_manage_batch(e.batch_id)));

do $$
declare t text;
begin
  foreach t in array array['exam_questions_bank', 'exams'] loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
  foreach t in array array['exam_questions_bank', 'exams', 'exam_attempts'] loop
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t, t);
  end loop;
end $$;

-- MCQ options must point at real choices; the exam paper may only use approved questions of the exam's course.
create or replace function public.exam_bank_check()
returns trigger language plpgsql as $$
begin
  if new.kind = 'mcq' and exists (select 1 from unnest(new.correct_options) c where c < 0 or c >= jsonb_array_length(new.options)) then
    raise exception 'A correct answer points at an option that does not exist.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists exam_bank_check_trg on public.exam_questions_bank;
create trigger exam_bank_check_trg before insert or update on public.exam_questions_bank
  for each row execute function public.exam_bank_check();

create or replace function public.exam_paper_check()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.exams;
  q public.exam_questions_bank;
begin
  select * into e from public.exams where id = coalesce(new.exam_id, old.exam_id);
  if exists (select 1 from public.exam_attempts where exam_id = e.id) then
    raise exception 'Students have already started this exam; its questions can no longer change.' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  select * into q from public.exam_questions_bank where id = new.question_id;
  if q.status <> 'approved' then raise exception 'Only approved questions can be used in an exam.' using errcode = 'P0001'; end if;
  if q.course_id <> (select course_id from public.batches where id = e.batch_id) then
    raise exception 'This question belongs to another course.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists exam_paper_check_trg on public.exam_paper;
create trigger exam_paper_check_trg before insert or update or delete on public.exam_paper
  for each row execute function public.exam_paper_check();

-- Publishing needs at least one question; a published exam's timing cannot be moved once attempts exist.
create or replace function public.exams_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    if not exists (select 1 from public.exam_paper where exam_id = new.id) then
      raise exception 'Add at least one question before publishing.' using errcode = 'P0001';
    end if;
    perform public.notify_batch_students(new.batch_id, 'exam', 'New exam: ' || new.title,
      'Opens ' || to_char(new.opens_at at time zone (select timezone from public.academy_settings where id = 1), 'DD Mon HH24:MI') ||
      ' · ' || new.duration_min || ' min', '/student/exams');
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.exam_attempts where exam_id = new.id)
     and (new.duration_min <> old.duration_min or new.batch_id <> old.batch_id or new.opens_at <> old.opens_at) then
    raise exception 'Students have already started this exam: duration, batch and opening time are locked. You can extend the closing time.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists exams_guard_trg on public.exams;
create trigger exams_guard_trg before insert or update on public.exams
  for each row execute function public.exams_guard();

-- ---------------------------------------------------------------------
-- Student RPCs
-- ---------------------------------------------------------------------
create or replace function public.start_exam_attempt(p_exam uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.exams;
  v_student uuid := public.my_student_id();
  v_open uuid;
  v_n int;
  v_order uuid[];
  v_id uuid;
begin
  if v_student is null then raise exception 'Only students can take exams.' using errcode = '42501'; end if;
  select * into e from public.exams where id = p_exam for update;
  if e.id is null or e.status <> 'published' or not public.student_in_batch(v_student, e.batch_id) then
    raise exception 'Exam not available.' using errcode = 'P0001';
  end if;
  select id into v_open from public.exam_attempts where exam_id = e.id and student_id = v_student and status = 'in_progress';
  if v_open is not null then return v_open; end if;   -- resume
  if now() < e.opens_at then raise exception 'This exam has not opened yet.' using errcode = 'P0001'; end if;
  if now() >= e.closes_at then raise exception 'This exam is closed.' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.exam_attempts where exam_id = e.id and student_id = v_student;
  if v_n >= e.max_attempts then raise exception 'You have used all your attempts.' using errcode = 'P0001'; end if;
  select array_agg(question_id order by case when e.shuffle_questions then random() else position end)
    into v_order from public.exam_paper where exam_id = e.id;
  insert into public.exam_attempts (exam_id, student_id, attempt_no, deadline_at, question_order, max_score)
  values (e.id, v_student, v_n + 1, least(now() + make_interval(mins => e.duration_min), e.closes_at), v_order,
          (select sum(marks) from public.exam_paper where exam_id = e.id))
  returning id into v_id;
  return v_id;
end $$;

-- The paper without answers, plus the student's saved answers and the server deadline.
create or replace function public.exam_attempt_paper(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.exam_attempts;
  e public.exams;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  if a.id is null or a.student_id is distinct from public.my_student_id() then raise exception 'Not found' using errcode = '42501'; end if;
  select * into e from public.exams where id = a.exam_id;
  return jsonb_build_object(
    'attempt_id', a.id, 'exam_id', e.id, 'title', e.title, 'instructions', e.instructions, 'status', a.status,
    'deadline_at', a.deadline_at, 'server_now', now(), 'attempt_no', a.attempt_no, 'max_attempts', e.max_attempts,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'kind', q.kind, 'prompt', q.prompt, 'options', q.options, 'marks', p.marks,
        'multi', q.kind = 'mcq' and cardinality(q.correct_options) > 1,
        'selected', ans.selected_options, 'text', ans.answer_text) order by o.ord)
      from unnest(a.question_order) with ordinality o(qid, ord)
      join public.exam_paper p on p.exam_id = e.id and p.question_id = o.qid
      join public.exam_questions_bank q on q.id = o.qid
      left join public.exam_answers ans on ans.attempt_id = a.id and ans.question_id = q.id), '[]'::jsonb));
end $$;

create or replace function public.save_exam_answer(p_attempt uuid, p_question uuid, p_selected int[] default null, p_text text default null)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.exam_attempts;
  q public.exam_questions_bank;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a.id is null or a.student_id is distinct from public.my_student_id() then raise exception 'Not found' using errcode = '42501'; end if;
  if a.status <> 'in_progress' then raise exception 'This attempt is already submitted.' using errcode = 'P0001'; end if;
  -- 15 s grace only for network delay; the clock is the server's.
  if now() > a.deadline_at + interval '15 seconds' then raise exception 'Time is up. Your answers were saved up to the deadline.' using errcode = 'P0001'; end if;
  if not (p_question = any (a.question_order)) then raise exception 'Question is not part of this exam.' using errcode = 'P0001'; end if;
  select * into q from public.exam_questions_bank where id = p_question;
  if q.kind = 'mcq' then
    if p_selected is not null and exists (select 1 from unnest(p_selected) s where s < 0 or s >= jsonb_array_length(q.options)) then
      raise exception 'Invalid option.' using errcode = 'P0001';
    end if;
    p_text := null;
  else
    p_selected := null;
  end if;
  insert into public.exam_answers (attempt_id, question_id, selected_options, answer_text, saved_at)
  values (a.id, p_question, p_selected, p_text, now())
  on conflict (attempt_id, question_id) do update set selected_options = excluded.selected_options, answer_text = excluded.answer_text, saved_at = now();
  return now();
end $$;

-- Totals; becomes "evaluated" when no descriptive answer is waiting.
create or replace function public.exam_recompute(p_attempt uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.exam_attempts;
  v_mcq numeric; v_desc numeric; v_pending int;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  select coalesce(sum(coalesce(ans.awarded_marks, ans.auto_marks, 0)) filter (where q.kind = 'mcq'), 0),
         coalesce(sum(ans.awarded_marks) filter (where q.kind = 'descriptive'), 0)
    into v_mcq, v_desc
    from public.exam_answers ans join public.exam_questions_bank q on q.id = ans.question_id where ans.attempt_id = a.id;
  -- a descriptive question is pending if it has a non-empty answer and no marks yet
  select count(*) into v_pending from public.exam_answers ans join public.exam_questions_bank q on q.id = ans.question_id
   where ans.attempt_id = a.id and q.kind = 'descriptive' and ans.awarded_marks is null and coalesce(btrim(ans.answer_text), '') <> '';
  update public.exam_attempts set mcq_score = v_mcq, descriptive_score = v_desc, total_score = v_mcq + v_desc,
    status = case when status = 'in_progress' then status when v_pending = 0 then 'evaluated' else 'submitted' end,
    evaluated_at = case when v_pending = 0 and status <> 'in_progress' then coalesce(evaluated_at, now()) else null end
  where id = a.id;
end $$;
revoke execute on function public.exam_recompute(uuid) from public, anon, authenticated;

create or replace function public.finish_exam_attempt_internal(p_attempt uuid, p_auto boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.exam_attempts;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a.status <> 'in_progress' then return; end if;
  -- unanswered questions get an empty row so graders and totals see them
  insert into public.exam_answers (attempt_id, question_id)
  select a.id, qid from unnest(a.question_order) qid on conflict do nothing;
  -- MCQ: full marks only when the chosen set equals the correct set
  update public.exam_answers ans set auto_marks = case
      when ans.selected_options is not null
       and (select array_agg(x order by x) from unnest(ans.selected_options) x) = (select array_agg(x order by x) from unnest(q.correct_options) x)
      then p.marks else 0 end
    from public.exam_questions_bank q, public.exam_paper p
   where ans.attempt_id = a.id and q.id = ans.question_id and q.kind = 'mcq' and p.exam_id = a.exam_id and p.question_id = q.id;
  -- empty descriptive answers score 0 automatically
  update public.exam_answers ans set awarded_marks = 0, graded_at = now()
    from public.exam_questions_bank q
   where ans.attempt_id = a.id and q.id = ans.question_id and q.kind = 'descriptive' and coalesce(btrim(ans.answer_text), '') = '';
  update public.exam_attempts set status = 'submitted', submitted_at = least(now(), deadline_at + interval '15 seconds'), auto_submitted = p_auto where id = a.id;
  perform public.exam_recompute(a.id);
end $$;
revoke execute on function public.finish_exam_attempt_internal(uuid, boolean) from public, anon, authenticated;

create or replace function public.submit_exam_attempt(p_attempt uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.exam_attempts;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  if a.id is null or a.student_id is distinct from public.my_student_id() then raise exception 'Not found' using errcode = '42501'; end if;
  if a.status <> 'in_progress' then return a.status; end if;
  perform public.finish_exam_attempt_internal(a.id, now() > a.deadline_at + interval '15 seconds');
  return (select status from public.exam_attempts where id = a.id);
end $$;

-- pg_cron: submit attempts whose time ran out (the student closed the tab).
create or replace function public.close_expired_exam_attempts_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v int := 0;
begin
  for r in select id from public.exam_attempts where status = 'in_progress' and deadline_at + interval '15 seconds' < now() loop
    perform public.finish_exam_attempt_internal(r.id, true);
    v := v + 1;
  end loop;
  return v;
end $$;
revoke execute on function public.close_expired_exam_attempts_internal() from public, anon, authenticated;

-- Student view of own attempts: marks only once results are visible.
create or replace function public.results_visible(e public.exams, a public.exam_attempts)
returns boolean language sql stable as $$
  select a.status = 'evaluated' and (e.results_mode = 'auto' or e.results_released_at is not null);
$$;

create or replace function public.my_exam_attempts(p_exam uuid default null)
returns table (attempt_id uuid, exam_id uuid, attempt_no int, status text, started_at timestamptz, deadline_at timestamptz,
               submitted_at timestamptz, auto_submitted boolean, results_visible boolean, total_score numeric, max_score numeric,
               passed boolean, feedback text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.id, a.exam_id, a.attempt_no, a.status, a.started_at, a.deadline_at, a.submitted_at, a.auto_submitted,
         public.results_visible(e, a),
         case when public.results_visible(e, a) then a.total_score end,
         a.max_score,
         case when public.results_visible(e, a) then a.total_score >= a.max_score * e.pass_pct / 100 end,
         case when public.results_visible(e, a) then a.feedback end
  from public.exam_attempts a join public.exams e on e.id = a.exam_id
  where a.student_id = public.my_student_id() and (p_exam is null or a.exam_id = p_exam)
  order by a.started_at desc;
$$;

-- Per-question result for the student (only when results are visible): marks, feedback, correct option(s).
create or replace function public.my_exam_result(p_attempt uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.exam_attempts; e public.exams;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  if a.id is null or a.student_id is distinct from public.my_student_id() then raise exception 'Not found' using errcode = '42501'; end if;
  select * into e from public.exams where id = a.exam_id;
  if not public.results_visible(e, a) then return null; end if;
  return jsonb_build_object('total', a.total_score, 'max', a.max_score, 'pass_pct', e.pass_pct, 'feedback', a.feedback,
    'questions', (select jsonb_agg(jsonb_build_object('prompt', q.prompt, 'kind', q.kind, 'options', q.options,
        'correct', q.correct_options, 'selected', ans.selected_options, 'text', ans.answer_text, 'marks', p.marks,
        'scored', coalesce(ans.awarded_marks, ans.auto_marks, 0), 'feedback', ans.grader_feedback, 'explanation', q.explanation) order by o.ord)
      from unnest(a.question_order) with ordinality o(qid, ord)
      join public.exam_paper p on p.exam_id = e.id and p.question_id = o.qid
      join public.exam_questions_bank q on q.id = o.qid
      left join public.exam_answers ans on ans.attempt_id = a.id and ans.question_id = q.id));
end $$;

-- ---------------------------------------------------------------------
-- Mentor RPCs
-- ---------------------------------------------------------------------
create or replace function public.grade_exam_answer(p_attempt uuid, p_question uuid, p_marks numeric, p_feedback text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.exam_attempts; v_max numeric; v_kind text;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a.id is null or not exists (select 1 from public.exams e where e.id = a.exam_id and public.can_manage_batch(e.batch_id)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if a.status = 'in_progress' then raise exception 'The student has not submitted yet.' using errcode = 'P0001'; end if;
  select p.marks, q.kind into v_max, v_kind from public.exam_paper p join public.exam_questions_bank q on q.id = p.question_id
   where p.exam_id = a.exam_id and p.question_id = p_question;
  if v_max is null then raise exception 'Question is not part of this exam.' using errcode = 'P0001'; end if;
  if p_marks is null or p_marks < 0 or p_marks > v_max then raise exception 'Marks must be between 0 and %.', v_max using errcode = 'P0001'; end if;
  update public.exam_answers set awarded_marks = p_marks, grader_feedback = nullif(btrim(coalesce(p_feedback, '')), ''), graded_by = auth.uid(), graded_at = now()
   where attempt_id = a.id and question_id = p_question;
  perform public.log_action('exam_answer_graded', 'exam_attempts', a.id::text, jsonb_build_object('question', p_question, 'marks', p_marks, 'kind', v_kind));
  perform public.exam_recompute(a.id);
  update public.exam_attempts set evaluated_by = auth.uid() where id = a.id and status = 'evaluated';
end $$;

create or replace function public.set_exam_feedback(p_attempt uuid, p_feedback text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.exam_attempts a join public.exams e on e.id = a.exam_id
                 where a.id = p_attempt and public.can_manage_batch(e.batch_id)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.exam_attempts set feedback = nullif(btrim(coalesce(p_feedback, '')), '') where id = p_attempt;
end $$;

create or replace function public.release_exam_results(p_exam uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.exams; v int;
begin
  select * into e from public.exams where id = p_exam for update;
  if e.id is null or not public.can_manage_batch(e.batch_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.exam_attempts where exam_id = e.id and status = 'submitted') then
    raise exception 'Some answers still need marks.' using errcode = 'P0001';
  end if;
  update public.exams set results_released_at = coalesce(results_released_at, now()) where id = e.id;
  insert into public.notifications (recipient_id, type, title, body, link)
  select distinct s.profile_id, 'exam', 'Result published: ' || e.title, null, '/student/exams'
  from public.exam_attempts a join public.students s on s.id = a.student_id
  where a.exam_id = e.id and a.status = 'evaluated' and s.profile_id is not null;
  get diagnostics v = row_count;
  return v;
end $$;

-- Notify the student when an auto-mode attempt becomes evaluated.
create or replace function public.exam_attempt_evaluated_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.exams;
begin
  if new.status = 'evaluated' and old.status <> 'evaluated' then
    select * into e from public.exams where id = new.exam_id;
    if e.results_mode = 'auto' then
      perform public.notify((select profile_id from public.students where id = new.student_id), 'exam', 'Result ready: ' || e.title,
        'Score ' || new.total_score || ' / ' || new.max_score, '/student/exams/' || e.id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists exam_attempt_evaluated_trg on public.exam_attempts;
create trigger exam_attempt_evaluated_trg after update of status on public.exam_attempts
  for each row execute function public.exam_attempt_evaluated_notify();

revoke execute on function public.start_exam_attempt(uuid), public.exam_attempt_paper(uuid), public.save_exam_answer(uuid, uuid, int[], text),
  public.submit_exam_attempt(uuid), public.my_exam_attempts(uuid), public.my_exam_result(uuid), public.grade_exam_answer(uuid, uuid, numeric, text),
  public.set_exam_feedback(uuid, text), public.release_exam_results(uuid) from public, anon;
grant execute on function public.start_exam_attempt(uuid), public.exam_attempt_paper(uuid), public.save_exam_answer(uuid, uuid, int[], text),
  public.submit_exam_attempt(uuid), public.my_exam_attempts(uuid), public.my_exam_result(uuid), public.grade_exam_answer(uuid, uuid, numeric, text),
  public.set_exam_feedback(uuid, text), public.release_exam_results(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-exam-autosubmit';
    perform cron.schedule('briwon-exam-autosubmit', '* * * * *', 'select public.close_expired_exam_attempts_internal();');
  end if;
end $$;

-- Rollback (manual): drop table public.exam_answers, public.exam_attempts, public.exam_paper, public.exams, public.exam_questions_bank;
-- select cron.unschedule('briwon-exam-autosubmit');

notify pgrst, 'reload schema';
commit;
