-- =====================================================================
-- F. Student portfolio (additive)
--
--   portfolios       one per student: public name, headline, about, slug,
--                    what to show (skills, certificates, projects),
--                    status private → pending_review → published (or hidden by admin),
--                    consent_at / consent_version recorded when the STUDENT agrees
--   portfolio_items  projects or work the student adds (title, description, https link);
--                    optionally linked to their own APPROVED project submission
--                    ("verified by Briwon")
--
-- Rules (database, not browser):
--   * nothing is public without the student's own consent (consent_at set by the
--     student through set_portfolio_visibility); staff cannot give consent for them
--   * an admin reviews before the first publish and after every content change
--   * the student can withdraw at any time (immediately private)
--   * public text refuses e-mail addresses and phone numbers
--   * the public page reads ONLY through public_portfolio(slug): display name,
--     headline, about, chosen skills, approved certificates (number, course, date),
--     visible items. Never e-mail, phone, address, date of birth, fees,
--     attendance, marks, resume or photo.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.portfolios (
  student_id         uuid primary key references public.students (id) on delete cascade,
  slug               text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$'),
  display_name       text not null check (length(trim(display_name)) between 2 and 80),
  headline           text check (headline is null or length(headline) <= 120),
  about              text check (about is null or length(about) <= 1500),
  show_skills        boolean not null default true,
  show_certificates  boolean not null default true,
  show_projects      boolean not null default true,
  status             text not null default 'private' check (status in ('private', 'pending_review', 'published', 'hidden')),
  consent_at         timestamptz,
  consent_version    text,
  review_note        text,
  reviewed_by        uuid references public.profiles (id),
  reviewed_at        timestamptz,
  published_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint portfolio_public_needs_consent check (status not in ('pending_review', 'published') or consent_at is not null)
);

create table if not exists public.portfolio_items (
  id                     uuid primary key default gen_random_uuid(),
  student_id             uuid not null references public.portfolios (student_id) on delete cascade,
  title                  text not null check (length(trim(title)) between 2 and 120),
  description            text check (description is null or length(description) <= 1000),
  link                   text check (link is null or link ~* '^https://[^\s]+$'),
  project_submission_id  uuid references public.project_submissions (id) on delete set null,
  is_visible             boolean not null default true,
  sort_order             int not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists portfolio_items_student_idx on public.portfolio_items (student_id, sort_order);

-- E-mail addresses or phone-like numbers in public text.
create or replace function public.has_contact_details(p text)
returns boolean language sql immutable as $$
  select coalesce(p, '') ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
      or regexp_replace(coalesce(p, ''), '[\s().-]', '', 'g') ~ '(\+?\d{10,})';
$$;

create or replace function public.portfolios_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_internal boolean := coalesce(current_setting('briwon.portfolio_internal', true), '') = '1';
begin
  if public.has_contact_details(new.display_name) or public.has_contact_details(new.headline) or public.has_contact_details(new.about) then
    raise exception 'Do not put e-mail addresses or phone numbers on your public portfolio.' using errcode = 'P0001';
  end if;
  new.slug := lower(new.slug);
  if tg_op = 'INSERT' then
    if not public.is_service_call() and new.student_id is distinct from public.my_student_id() then
      raise exception 'You can only create your own portfolio.' using errcode = '42501';
    end if;
    new.status := 'private'; new.consent_at := null; new.consent_version := null; new.reviewed_by := null;
    new.reviewed_at := null; new.published_at := null; new.review_note := null;
    return new;
  end if;
  new.student_id := old.student_id; new.created_at := old.created_at;
  if not v_internal and not public.is_service_call() then
    -- status, consent and review fields change only through the RPCs below
    new.status := old.status; new.consent_at := old.consent_at; new.consent_version := old.consent_version;
    new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at; new.published_at := old.published_at;
    new.review_note := old.review_note;
    -- a content change on a public portfolio goes back to review
    if old.status = 'published' and (new.slug, new.display_name, new.headline, new.about, new.show_skills, new.show_certificates, new.show_projects)
        is distinct from (old.slug, old.display_name, old.headline, old.about, old.show_skills, old.show_certificates, old.show_projects) then
      new.status := 'pending_review';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists portfolios_guard_trg on public.portfolios;
create trigger portfolios_guard_trg before insert or update on public.portfolios
  for each row execute function public.portfolios_guard();
drop trigger if exists portfolios_audit on public.portfolios;
create trigger portfolios_audit after insert or update or delete on public.portfolios
  for each row execute function public.audit_trigger();

create or replace function public.portfolio_items_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.has_contact_details(new.title) or public.has_contact_details(new.description) then
    raise exception 'Do not put e-mail addresses or phone numbers on your public portfolio.' using errcode = 'P0001';
  end if;
  if new.project_submission_id is not null and not exists (
      select 1 from public.project_submissions s where s.id = new.project_submission_id and s.student_id = new.student_id) then
    raise exception 'You can only link your own project submissions.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then new.student_id := old.student_id; new.created_at := old.created_at; end if;
  new.updated_at := now();
  -- a change on a public portfolio goes back to review
  perform set_config('briwon.portfolio_internal', '1', true);
  update public.portfolios set status = 'pending_review' where student_id = new.student_id and status = 'published';
  perform set_config('briwon.portfolio_internal', '', true);
  return new;
end $$;
drop trigger if exists portfolio_items_guard_trg on public.portfolio_items;
create trigger portfolio_items_guard_trg before insert or update on public.portfolio_items
  for each row execute function public.portfolio_items_guard();

alter table public.portfolios enable row level security;
alter table public.portfolio_items enable row level security;

-- Owner and admins read; mentors read portfolios of students they teach.
drop policy if exists portfolios_select on public.portfolios;
create policy portfolios_select on public.portfolios for select to authenticated using (
  student_id = public.my_student_id() or public.is_admin() or student_id = any (public.my_taught_student_ids()));
drop policy if exists portfolios_insert on public.portfolios;
create policy portfolios_insert on public.portfolios for insert to authenticated with check (student_id = public.my_student_id());
drop policy if exists portfolios_update on public.portfolios;
create policy portfolios_update on public.portfolios for update to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
drop policy if exists portfolios_delete on public.portfolios;
create policy portfolios_delete on public.portfolios for delete to authenticated using (student_id = public.my_student_id());

drop policy if exists portfolio_items_select on public.portfolio_items;
create policy portfolio_items_select on public.portfolio_items for select to authenticated using (
  student_id = public.my_student_id() or public.is_admin() or student_id = any (public.my_taught_student_ids()));
drop policy if exists portfolio_items_write on public.portfolio_items;
create policy portfolio_items_write on public.portfolio_items for all to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());

-- Student: ask to publish (with consent) or withdraw (make private).
create or replace function public.set_portfolio_visibility(p_action text, p_consent boolean default false)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.portfolios; v_student uuid := public.my_student_id();
begin
  if v_student is null then raise exception 'Only students have a portfolio.' using errcode = '42501'; end if;
  select * into p from public.portfolios where student_id = v_student for update;
  if p.student_id is null then raise exception 'Create your portfolio first.' using errcode = 'P0001'; end if;
  perform set_config('briwon.portfolio_internal', '1', true);
  if p_action = 'request' then
    if not coalesce(p_consent, false) then
      raise exception 'Tick the consent box to make your portfolio public.' using errcode = 'P0001';
    end if;
    if p.status = 'hidden' then raise exception 'An admin has hidden this portfolio. Contact the academy.' using errcode = 'P0001'; end if;
    update public.portfolios set status = case when status = 'published' then 'published' else 'pending_review' end,
      consent_at = now(), consent_version = 'v1', review_note = null where student_id = v_student;
    insert into public.notifications (recipient_id, type, title, body, link)
    select pr.id, 'general', 'Portfolio to review', p.display_name, '/admin/portfolios'
    from public.profiles pr where pr.role = 'admin' and pr.is_active and p.status <> 'published';
  elsif p_action = 'withdraw' then
    update public.portfolios set status = case when status = 'hidden' then 'hidden' else 'private' end,
      consent_at = null, consent_version = null, published_at = null where student_id = v_student;
  else
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;
  perform set_config('briwon.portfolio_internal', '', true);
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'portfolio_' || p_action, 'portfolios', v_student::text, jsonb_build_object('consent', p_action = 'request'));
  return (select status from public.portfolios where student_id = v_student);
end $$;
revoke execute on function public.set_portfolio_visibility(text, boolean) from public, anon;
grant execute on function public.set_portfolio_visibility(text, boolean) to authenticated;

-- Admin: approve (publish), send back (private with a note), or hide.
create or replace function public.review_portfolio(p_student uuid, p_decision text, p_note text default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.portfolios; v_profile uuid;
begin
  if not public.is_admin() then raise exception 'Only admins review portfolios.' using errcode = '42501'; end if;
  select * into p from public.portfolios where student_id = p_student for update;
  if p.student_id is null then raise exception 'Portfolio not found.' using errcode = 'P0001'; end if;
  if p_decision = 'approve' and (p.status <> 'pending_review' or p.consent_at is null) then
    raise exception 'Only a portfolio the student asked to publish can be approved.' using errcode = 'P0001';
  end if;
  if p_decision in ('reject', 'hide') and length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Write a short reason for the student.' using errcode = 'P0001';
  end if;
  perform set_config('briwon.portfolio_internal', '1', true);
  update public.portfolios set
    status = case p_decision when 'approve' then 'published' when 'reject' then 'private' when 'hide' then 'hidden' when 'unhide' then 'private' end,
    published_at = case when p_decision = 'approve' then coalesce(published_at, now()) else null end,
    review_note = nullif(trim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now()
  where student_id = p_student and p_decision in ('approve', 'reject', 'hide', 'unhide');
  if not found then raise exception 'Unknown decision.' using errcode = 'P0001'; end if;
  perform set_config('briwon.portfolio_internal', '', true);
  select profile_id into v_profile from public.students where id = p_student;
  if v_profile is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (v_profile, 'general',
      case p_decision when 'approve' then 'Your portfolio is public' when 'reject' then 'Portfolio needs changes' when 'hide' then 'Portfolio hidden by the academy' else 'Portfolio can be published again' end,
      left(coalesce(p_note, ''), 200), '/student/portfolio');
  end if;
  return (select status from public.portfolios where student_id = p_student);
end $$;
revoke execute on function public.review_portfolio(uuid, text, text) from public, anon;
grant execute on function public.review_portfolio(uuid, text, text) to authenticated;

-- Public page data. Only safe fields; only published portfolios with consent.
create or replace function public.public_portfolio(p_slug text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'display_name', p.display_name, 'headline', p.headline, 'about', p.about, 'slug', p.slug,
    'skills', case when p.show_skills then to_jsonb(coalesce(s.skills, '{}')) else '[]'::jsonb end,
    'certificates', case when p.show_certificates then coalesce((
        select jsonb_agg(jsonb_build_object('course', c.name, 'number', ce.certificate_number,
          'issued', ce.approved_at::date, 'grade', ce.grade, 'token', ce.verification_token) order by ce.approved_at desc)
        from public.certificates ce join public.courses c on c.id = ce.course_id
        where ce.student_id = p.student_id and ce.status = 'approved'), '[]'::jsonb) else '[]'::jsonb end,
    'items', case when p.show_projects then coalesce((
        select jsonb_agg(jsonb_build_object('title', i.title, 'description', i.description, 'link', i.link,
          'verified', exists (select 1 from public.project_submissions ps where ps.id = i.project_submission_id
                               and ps.student_id = p.student_id and ps.status = 'approved'))
          order by i.sort_order, i.created_at)
        from public.portfolio_items i where i.student_id = p.student_id and i.is_visible), '[]'::jsonb) else '[]'::jsonb end,
    'published_at', p.published_at)
  from public.portfolios p join public.students s on s.id = p.student_id
  where p.slug = lower(p_slug) and p.status = 'published' and p.consent_at is not null and s.archived_at is null;
$$;
revoke execute on function public.public_portfolio(text) from public;
grant execute on function public.public_portfolio(text) to anon, authenticated;

-- Rollback (manual): drop table public.portfolio_items, public.portfolios;
-- drop function public.public_portfolio(text), public.review_portfolio(uuid, text, text),
-- public.set_portfolio_visibility(text, boolean), public.portfolios_guard(), public.portfolio_items_guard(),
-- public.has_contact_details(text).
