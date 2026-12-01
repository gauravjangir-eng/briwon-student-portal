-- =====================================================================
-- Stage 6: certificate management
--  * who revoked a certificate and when, plus an event history
--    (issued / revoked / re-issued) alongside the audit log
--  * one call that returns eligibility for every enrollment the caller
--    may see (admin: all, trainer: own batches) for the dashboard
--  * public lookup by certificate number (as well as the QR token)
-- =====================================================================

alter table public.certificates
  add column revoked_by uuid references public.profiles (id),
  add column revoked_at timestamptz;

create table public.certificate_events (
  id              bigint generated always as identity primary key,
  certificate_id  uuid not null references public.certificates (id) on delete cascade,
  event           text not null check (event in ('issued', 'revoked', 'reissued')),
  reason          text,
  actor_id        uuid,
  recorded_at     timestamptz not null default now()
);
create index certificate_events_cert_idx on public.certificate_events (certificate_id);

create or replace function public.certificates_events()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    insert into public.certificate_events (certificate_id, event, actor_id)
    values (new.id, case when tg_op = 'UPDATE' and old.status = 'revoked' then 'reissued' else 'issued' end, auth.uid());
  elsif tg_op = 'UPDATE' and new.status = 'revoked' and old.status is distinct from 'revoked' then
    insert into public.certificate_events (certificate_id, event, reason, actor_id) values (new.id, 'revoked', new.revoked_reason, auth.uid());
  end if;
  return new;
end $$;
create trigger certificates_events after insert or update on public.certificates
  for each row execute function public.certificates_events();

insert into public.certificate_events (certificate_id, event, actor_id, recorded_at)
select id, 'issued', approved_by, coalesce(approved_at, created_at) from public.certificates where status in ('approved', 'revoked');
insert into public.certificate_events (certificate_id, event, reason, recorded_at)
select id, 'revoked', revoked_reason, updated_at from public.certificates where status = 'revoked';

alter table public.certificate_events enable row level security;
create policy certificate_events_select on public.certificate_events for select to authenticated using (
  (select public.is_admin())
  or exists (select 1 from public.certificates c where c.id = certificate_id and c.student_id = (select public.my_student_id())));

-- Revoke: only an issued certificate, with a reason; record who and when; tell the student.
create or replace function public.revoke_certificate(p_certificate uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.certificates;
begin
  perform public.assert_admin();
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'A reason is required'; end if;
  select * into c from public.certificates where id = p_certificate for update;
  if c.id is null or c.status <> 'approved' then raise exception 'Only an issued certificate can be revoked'; end if;
  update public.certificates
     set status = 'revoked', revoked_reason = trim(p_reason), revoked_by = auth.uid(), revoked_at = now()
   where id = c.id;
  perform public.notify((select profile_id from public.students where id = c.student_id), 'certificate_revoked',
    'Your certificate was revoked', left(trim(p_reason), 200), '/student/certificate');
end $$;

-- Re-issuing a revoked certificate clears the revocation fields.
create or replace function public.certificates_clear_revocation()
returns trigger language plpgsql as $$
begin
  if new.status = 'approved' and old.status = 'revoked' then
    new.revoked_by := null; new.revoked_at := null;
  end if;
  return new;
end $$;
create trigger certificates_clear_revocation before update on public.certificates
  for each row execute function public.certificates_clear_revocation();

-- Eligibility for every enrollment the caller may see, in one round trip.
create or replace function public.certificate_overview(p_batch uuid default null)
returns table (enrollment_id uuid, eligibility jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, public.certificate_eligibility(e.id)
  from public.enrollments e
  where e.status in ('active', 'completed')
    and (p_batch is null or e.batch_id = p_batch)
    and ((select public.is_admin()) or e.batch_id = any ((select public.my_batch_ids())::uuid[]));
$$;
revoke execute on function public.certificate_overview(uuid) from public, anon;
grant execute on function public.certificate_overview(uuid) to authenticated;

-- Public: find the verification token from a printed certificate number.
-- Returns nothing for unknown or never-issued numbers.
create or replace function public.certificate_token_by_number(p_number text)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select verification_token from public.certificates
  where certificate_number = upper(trim(p_number)) and status in ('approved', 'revoked');
$$;
grant execute on function public.certificate_token_by_number(text) to anon, authenticated;
