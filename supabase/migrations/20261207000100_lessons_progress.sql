-- =====================================================================
-- LMS: lessons inside modules + per-student lesson progress
--
-- Additive only. Creates two NEW tables (lessons, lesson_progress), two
-- helper functions and one notification trigger. No existing table,
-- column or row is changed or dropped. Safe to run more than once.
--
-- Rules (enforced in the database, not only in the app):
--   * only admins create, edit, publish or remove lessons;
--   * a new lesson starts as DRAFT, so unapproved content is never shown
--     to students as official curriculum;
--   * students see PUBLISHED lessons of courses they are enrolled in
--     (active or completed enrollment) and nothing else;
--   * trainers see every lesson (draft too) of courses they teach;
--   * a student can mark only their own progress, only for a lesson they
--     can see; the completion time is always the server time;
--   * staff can read progress only for students they may see.
--   * publishing a lesson notifies the enrolled students (in-app only).
--
-- Rollback: drop the trigger lessons_notify_publish, then the tables
-- lesson_progress and lessons (they hold only lesson content and ticks).
-- =====================================================================

create table if not exists public.lessons (
  id                uuid primary key default gen_random_uuid(),
  module_id         uuid not null references public.modules (id) on delete cascade,
  title             text not null check (length(trim(title)) between 2 and 150),
  summary           text check (summary is null or length(summary) <= 500),
  content           text check (content is null or length(content) <= 20000),
  video_url         text check (video_url is null or video_url ~* '^https?://[^\s]+$'),
  resource_url      text check (resource_url is null or resource_url ~* '^https?://[^\s]+$'),
  duration_minutes  int check (duration_minutes is null or duration_minutes between 1 and 600),
  position          int not null check (position > 0),
  status            text not null default 'draft' check (status in ('draft', 'published')),
  published_at      timestamptz,
  created_by        uuid references public.profiles (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (module_id, position) deferrable initially deferred
);
create index if not exists lessons_module_idx on public.lessons (module_id, position);

create table if not exists public.lesson_progress (
  student_id    uuid not null references public.students (id) on delete cascade,
  lesson_id     uuid not null references public.lessons (id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (student_id, lesson_id)
);
create index if not exists lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;

grant select, insert, update, delete on public.lessons, public.lesson_progress to authenticated;
grant all on public.lessons, public.lesson_progress to service_role;

-- Course ids the signed-in student is enrolled in (active or completed).
create or replace function public.my_course_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct e.course_id), '{}') from public.enrollments e
  where e.student_id = public.my_student_id() and e.status in ('active', 'completed');
$$;
revoke execute on function public.my_course_ids() from public, anon;

-- Course ids of the batches the signed-in trainer is assigned to.
create or replace function public.my_taught_course_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct b.course_id), '{}')
  from public.batch_trainers bt join public.batches b on b.id = bt.batch_id
  where bt.trainer_id = public.my_trainer_id();
$$;
revoke execute on function public.my_taught_course_ids() from public, anon;

-- Course of a lesson (bypasses RLS on modules; modules are readable anyway).
create or replace function public.lesson_course_id(p_module uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select course_id from public.modules where id = p_module;
$$;
revoke execute on function public.lesson_course_id(uuid) from public, anon;

-- lessons: read ---------------------------------------------------------
drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to authenticated using (
  (select public.is_admin())
  or public.lesson_course_id(module_id) = any ((select public.my_taught_course_ids())::uuid[])
  or (status = 'published' and public.lesson_course_id(module_id) = any ((select public.my_course_ids())::uuid[]))
);
-- lessons: write (admin only) -----------------------------------------
drop policy if exists lessons_write on public.lessons;
create policy lessons_write on public.lessons for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- lesson_progress -------------------------------------------------------
drop policy if exists lesson_progress_select on public.lesson_progress;
create policy lesson_progress_select on public.lesson_progress for select to authenticated using (
  (select public.is_admin())
  or student_id = (select public.my_student_id())
  or student_id = any ((select public.my_taught_student_ids())::uuid[])
);
drop policy if exists lesson_progress_insert on public.lesson_progress;
create policy lesson_progress_insert on public.lesson_progress for insert to authenticated with check (
  student_id = (select public.my_student_id())
  and exists (select 1 from public.lessons l where l.id = lesson_id and l.status = 'published')
);
drop policy if exists lesson_progress_delete on public.lesson_progress;
create policy lesson_progress_delete on public.lesson_progress for delete to authenticated using (
  student_id = (select public.my_student_id())
);
-- No update policy: a tick is added or removed, never edited.

-- Server time for completion, whatever the browser sends.
create or replace function public.lesson_progress_server_time()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.completed_at := now();
  return new;
end $$;
drop trigger if exists lesson_progress_server_time on public.lesson_progress;
create trigger lesson_progress_server_time before insert on public.lesson_progress
  for each row execute function public.lesson_progress_server_time();

-- Keep updated_at / published_at right.
create or replace function public.lessons_touch()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := now();
  elsif new.status = 'draft' then
    new.published_at := null;
  end if;
  return new;
end $$;
drop trigger if exists lessons_touch on public.lessons;
create trigger lessons_touch before insert or update on public.lessons
  for each row execute function public.lessons_touch();

-- "New course material" notification when a lesson is published.
create or replace function public.lessons_notify_publish()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_course uuid; v_module text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    select m.course_id, m.title into v_course, v_module from public.modules m where m.id = new.module_id;
    insert into public.notifications (recipient_id, type, title, body, link)
    select distinct s.profile_id, 'course_material', 'New lesson: ' || new.title, v_module, '/student/course/lessons/' || new.id
    from public.enrollments e join public.students s on s.id = e.student_id
    where e.course_id = v_course and e.status = 'active' and s.profile_id is not null and s.archived_at is null;
  end if;
  return new;
end $$;
revoke execute on function public.lessons_notify_publish() from public, anon, authenticated;
drop trigger if exists lessons_notify_publish on public.lessons;
create trigger lessons_notify_publish after insert or update of status on public.lessons
  for each row execute function public.lessons_notify_publish();

notify pgrst, 'reload schema';
