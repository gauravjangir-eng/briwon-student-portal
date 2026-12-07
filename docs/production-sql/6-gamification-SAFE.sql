-- =====================================================================
-- Briwon Academy · step1-SAFE · N. Gamification (badges + opt-in leaderboard)
--
-- WHAT IT DOES: only ADDS 3 new tables (badges, student_badges,
-- gamification_prefs), their security rules (RLS), functions, and one pg_cron
-- job (briwon-badges, hourly). Six badge definitions are added SWITCHED OFF:
-- nothing is awarded until an admin reviews and switches them on.
-- Points (rules, ledger, corrections) are NOT changed.
-- It does NOT change or delete any existing data.
-- Runs in ONE transaction: if anything fails, nothing is changed. Safe to run twice.
--
-- (I. Reports/exports needs no SQL.)
-- Needs the earlier step1-SAFE files (especially online exams) first.
--
-- HOW: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Then run step2-check-READONLY.sql and send me the result.
-- =====================================================================
begin;
-- =====================================================================
-- N. Gamification: badges and an opt-in leaderboard (additive)
--
-- Points already exist (points_rules, points_transactions, points_requests):
-- they are given only by the system from verified records (attendance,
-- submissions, results) or by staff with a reason, and every admin correction
-- is a ledger row with reason and author. This file does NOT change points.
--
--   badges            badge definitions: what must be achieved (criteria + threshold).
--                     ALL START SWITCHED OFF: an admin reviews the names and
--                     thresholds and switches them on. Nothing is awarded until then.
--   student_badges    awards, made ONLY by award_badges_internal() from verified data
--                     (points ledger, attendance, on-time reviewed submissions,
--                     evaluated online exams, approved projects, approved
--                     certificates). Nobody can insert one from the browser, so
--                     students cannot award themselves. Admins may revoke (reason
--                     required, audit-logged); a revoked badge is not re-awarded
--                     unless an admin restores it.
--   gamification_prefs  leaderboard is OPT-IN (default off). The leaderboard shows
--                     first name + last initial and points only.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.badges (
  key          text primary key check (key ~ '^[a-z0-9_]{3,40}$'),
  name         text not null check (length(trim(name)) between 2 and 60),
  description  text not null check (length(description) <= 300),
  criteria     text not null check (criteria in ('points_total', 'attendance_present', 'assignments_on_time', 'exams_passed', 'projects_approved', 'certificate')),
  threshold    int not null check (threshold between 1 and 100000),
  enabled      boolean not null default false,
  sort_order   int not null default 0,
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now()
);

insert into public.badges (key, name, description, criteria, threshold, sort_order) values
  ('first_100_points', 'Century', 'Reach 100 points.', 'points_total', 100, 10),
  ('regular_20', 'Regular', 'Present (or late) in 20 classes.', 'attendance_present', 20, 20),
  ('on_time_5', 'On time', 'Five assignments submitted before the deadline and reviewed.', 'assignments_on_time', 5, 30),
  ('exam_pass_3', 'Test taker', 'Pass three online exams.', 'exams_passed', 3, 40),
  ('builder_1', 'Builder', 'Have a project approved by your mentor.', 'projects_approved', 1, 50),
  ('certified', 'Certified', 'Receive an approved course certificate.', 'certificate', 1, 60)
on conflict (key) do nothing;

create table if not exists public.student_badges (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.students (id) on delete cascade,
  badge_key      text not null references public.badges (key) on delete restrict,
  awarded_at     timestamptz not null default now(),
  evidence       jsonb not null default '{}',
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles (id),
  revoke_reason  text,
  unique (student_id, badge_key)
);

create table if not exists public.gamification_prefs (
  student_id           uuid primary key references public.students (id) on delete cascade,
  show_on_leaderboard  boolean not null default false,
  updated_at           timestamptz not null default now()
);

drop trigger if exists badges_audit on public.badges;
create trigger badges_audit after insert or update on public.badges for each row execute function public.audit_trigger();
drop trigger if exists student_badges_audit on public.student_badges;
create trigger student_badges_audit after insert or update or delete on public.student_badges for each row execute function public.audit_trigger();

create or replace function public.badges_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.key := old.key; new.criteria := old.criteria;  -- what a badge measures never changes; add a new badge instead
  new.updated_by := auth.uid(); new.updated_at := now();
  return new;
end $$;
drop trigger if exists badges_guard_trg on public.badges;
create trigger badges_guard_trg before update on public.badges for each row execute function public.badges_guard();

alter table public.badges enable row level security;
alter table public.student_badges enable row level security;
alter table public.gamification_prefs enable row level security;

drop policy if exists badges_select on public.badges;
create policy badges_select on public.badges for select to authenticated using (enabled or public.is_admin());
drop policy if exists badges_update on public.badges;
create policy badges_update on public.badges for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- no insert / delete policy: badge definitions come from migrations

drop policy if exists student_badges_select on public.student_badges;
create policy student_badges_select on public.student_badges for select to authenticated using (
  public.is_admin() or student_id = public.my_student_id() or student_id = any (public.my_taught_student_ids()));
-- no insert / update / delete policy: awards only via award_badges_internal(), revokes via revoke_badge()

drop policy if exists gamification_prefs_own on public.gamification_prefs;
create policy gamification_prefs_own on public.gamification_prefs for all to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
drop policy if exists gamification_prefs_admin on public.gamification_prefs;
create policy gamification_prefs_admin on public.gamification_prefs for select to authenticated using (public.is_admin());

-- Verified progress of one student towards a criterion.
create or replace function public.badge_progress(p_student uuid, p_criteria text)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select case p_criteria
    when 'points_total' then (select coalesce(sum(points), 0)::int from public.points_transactions where student_id = p_student)
    when 'attendance_present' then (select count(*)::int from public.attendance where student_id = p_student and status in ('present', 'late'))
    when 'assignments_on_time' then (select count(*)::int from public.submissions where student_id = p_student and not is_late and status = 'approved')
    when 'exams_passed' then (select count(distinct a.exam_id)::int from public.exam_attempts a join public.exams e on e.id = a.exam_id
                               where a.student_id = p_student and a.status = 'evaluated' and a.max_score > 0
                                 and a.total_score * 100.0 / a.max_score >= e.pass_pct)
    when 'projects_approved' then (select count(*)::int from public.project_submissions where student_id = p_student and status = 'approved')
    when 'certificate' then (select count(*)::int from public.certificates where student_id = p_student and status = 'approved')
    else 0 end;
$$;
revoke execute on function public.badge_progress(uuid, text) from public, anon, authenticated;

-- Awards every enabled badge whose verified progress reaches the threshold. Never re-awards revoked badges.
create or replace function public.award_badges_internal()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; s record; v int; n int := 0; v_profile uuid;
begin
  for b in select * from public.badges where enabled loop
    for s in select st.id, st.profile_id from public.students st
             where st.status in ('active', 'graduated') and st.archived_at is null
               and not exists (select 1 from public.student_badges sb where sb.student_id = st.id and sb.badge_key = b.key) loop
      v := public.badge_progress(s.id, b.criteria);
      if v >= b.threshold then
        insert into public.student_badges (student_id, badge_key, evidence)
        values (s.id, b.key, jsonb_build_object('criteria', b.criteria, 'value', v, 'threshold', b.threshold))
        on conflict (student_id, badge_key) do nothing;
        if found then
          n := n + 1;
          if s.profile_id is not null then
            insert into public.notifications (recipient_id, type, title, body, link)
            values (s.profile_id, 'general', 'New badge: ' || b.name, b.description, '/student/points');
          end if;
        end if;
      end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.award_badges_internal() from public, anon, authenticated;

create or replace function public.run_badge_awards()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_admin() or public.is_service_call()) then raise exception 'Only admins can run badge awards.' using errcode = '42501'; end if;
  return public.award_badges_internal();
end $$;
revoke execute on function public.run_badge_awards() from public, anon;
grant execute on function public.run_badge_awards() to authenticated;

create or replace function public.revoke_badge(p_award uuid, p_reason text, p_restore boolean default false)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Only admins can revoke badges.' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Give a reason (5+ characters).' using errcode = 'P0001'; end if;
  if p_restore then
    update public.student_badges set revoked_at = null, revoked_by = null, revoke_reason = null where id = p_award and revoked_at is not null;
  else
    update public.student_badges set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = trim(p_reason) where id = p_award and revoked_at is null;
  end if;
  if not found then raise exception 'Badge award not found.' using errcode = 'P0001'; end if;
  perform public.log_action(case when p_restore then 'badge_restore' else 'badge_revoke' end, 'student_badges', p_award::text, jsonb_build_object('reason', trim(p_reason)));
end $$;
revoke execute on function public.revoke_badge(uuid, text, boolean) from public, anon;
grant execute on function public.revoke_badge(uuid, text, boolean) to authenticated;

-- Progress for the caller (student) on each enabled badge.
create or replace function public.my_badge_progress()
returns table (badge_key text, name text, description text, threshold int, progress int, awarded_at timestamptz, revoked boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select b.key, b.name, b.description, b.threshold,
         least(public.badge_progress(public.my_student_id(), b.criteria), b.threshold),
         sb.awarded_at, sb.revoked_at is not null
  from public.badges b
  left join public.student_badges sb on sb.badge_key = b.key and sb.student_id = public.my_student_id()
  where b.enabled and public.my_student_id() is not null
  order by b.sort_order;
$$;
revoke execute on function public.my_badge_progress() from public, anon;
grant execute on function public.my_badge_progress() to authenticated;

-- Opt-in leaderboard for one batch: first name + last initial, points in the last p_days days.
create or replace function public.batch_leaderboard(p_batch uuid, p_days int default 30)
returns table (rank int, display_name text, points int, is_me boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_admin() or public.trainer_teaches_batch(p_batch) or p_batch = any (public.my_enrolled_batch_ids())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  with members as (
    select st.id, st.full_name from public.enrollments e join public.students st on st.id = e.student_id
    join public.gamification_prefs gp on gp.student_id = st.id and gp.show_on_leaderboard
    where e.batch_id = p_batch and e.status in ('active', 'completed') and st.archived_at is null
  ), totals as (
    select m.id, m.full_name, coalesce(sum(t.points), 0)::int as pts
    from members m left join public.points_transactions t on t.student_id = m.id and t.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
    group by m.id, m.full_name
  ), ranked as (
    select rank() over (order by pts desc)::int as rk, split_part(trim(full_name), ' ', 1) ||
           case when position(' ' in trim(full_name)) > 0 then ' ' || left(split_part(trim(full_name), ' ', array_length(string_to_array(trim(full_name), ' '), 1)), 1) || '.' else '' end as dn,
           pts, id = public.my_student_id() as me
    from totals
  )
  select rk, dn, pts, me from ranked where rk <= 10 or me order by rk, dn;
end $$;
revoke execute on function public.batch_leaderboard(uuid, int) from public, anon;
grant execute on function public.batch_leaderboard(uuid, int) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'briwon-badges';
    perform cron.schedule('briwon-badges', '20 * * * *', 'select public.award_badges_internal();');
  end if;
end $$;

-- Rollback (manual): select cron.unschedule('briwon-badges'); drop table public.gamification_prefs, public.student_badges, public.badges;
-- drop the functions above.

notify pgrst, 'reload schema';
commit;
