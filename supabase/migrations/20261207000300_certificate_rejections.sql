-- =====================================================================
-- Certificates: admin can decline (reject) a certificate with a reason
--
-- Additive only. Creates one NEW table (certificate_decisions) and one
-- function (reject_certificate). Existing certificates, constraints and
-- functions are not changed. Safe to run more than once.
--
-- A decision is history: declining does not delete anything and does not
-- stop a later approval (for example after the student fixes a missing
-- requirement). An issued certificate cannot be declined: revoke it.
--
-- Rollback: drop function public.reject_certificate(uuid, text);
--           drop table public.certificate_decisions;
-- =====================================================================

create table if not exists public.certificate_decisions (
  id             uuid primary key default gen_random_uuid(),
  enrollment_id  uuid not null references public.enrollments (id),
  student_id     uuid not null references public.students (id),
  decision       text not null check (decision in ('rejected')),
  reason         text not null check (length(trim(reason)) between 5 and 1000),
  decided_by     uuid references public.profiles (id),
  decided_at     timestamptz not null default now()
);
create index if not exists certificate_decisions_enrollment_idx on public.certificate_decisions (enrollment_id, decided_at desc);

alter table public.certificate_decisions enable row level security;
grant select on public.certificate_decisions to authenticated;
grant all on public.certificate_decisions to service_role;

drop policy if exists certificate_decisions_select on public.certificate_decisions;
create policy certificate_decisions_select on public.certificate_decisions for select to authenticated using (
  (select public.is_admin())
  or student_id = (select public.my_student_id())
  or student_id = any ((select public.my_taught_student_ids())::uuid[])
);
-- No insert/update/delete policies: rows are written only by reject_certificate().

create or replace function public.reject_certificate(p_enrollment uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.enrollments; v_status text;
begin
  perform public.assert_admin();
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'A reason is required'; end if;
  select * into e from public.enrollments where id = p_enrollment;
  if e.id is null then raise exception 'Enrollment not found'; end if;
  select status into v_status from public.certificates where enrollment_id = p_enrollment;
  if v_status = 'approved' then raise exception 'This certificate is already issued. Revoke it instead.'; end if;
  insert into public.certificate_decisions (enrollment_id, student_id, decision, reason, decided_by)
  values (e.id, e.student_id, 'rejected', trim(p_reason), auth.uid());
  perform public.log_action('certificate_rejected', 'enrollments', e.id::text, jsonb_build_object('reason', trim(p_reason)));
  perform public.notify((select profile_id from public.students where id = e.student_id), 'certificate_rejected',
    'Certificate not approved yet', left(trim(p_reason), 200), '/student/certificate');
end $$;
revoke execute on function public.reject_certificate(uuid, text) from public, anon;
grant execute on function public.reject_certificate(uuid, text) to authenticated;

notify pgrst, 'reload schema';
