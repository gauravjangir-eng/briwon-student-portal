-- =====================================================================
-- Fee waivers get their own history, shown alongside payments.
-- (Changes to fees are also in the audit log through the existing trigger.)
-- Used for the withdrawal policy: payments are kept, the unpaid balance
-- stays outstanding, and an admin may waive it with a documented reason.
-- =====================================================================
create table public.fee_waiver_history (
  id               bigint generated always as identity primary key,
  fee_id           uuid not null references public.fees (id),
  previous_amount  numeric(12,2) not null,
  waived_amount    numeric(12,2) not null,
  reason           text,
  actor_id         uuid,
  recorded_at      timestamptz not null default now()
);
create index fee_waiver_history_fee_idx on public.fee_waiver_history (fee_id);

create or replace function public.fees_waiver_history()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.waived_amount is distinct from old.waived_amount then
    insert into public.fee_waiver_history (fee_id, previous_amount, waived_amount, reason, actor_id)
    values (new.id, old.waived_amount, new.waived_amount, new.waiver_reason, auth.uid());
  end if;
  return new;
end $$;
create trigger fees_waiver_history after update on public.fees
  for each row execute function public.fees_waiver_history();

-- Existing waivers start their history now
insert into public.fee_waiver_history (fee_id, previous_amount, waived_amount, reason, actor_id, recorded_at)
select id, 0, waived_amount, waiver_reason, waived_by, coalesce(waived_at, updated_at) from public.fees where waived_amount > 0;

alter table public.fee_waiver_history enable row level security;
-- Same audience as fees: admins, and the student for their own fee
create policy fee_waiver_history_select on public.fee_waiver_history for select to authenticated using (
  public.is_admin()
  or exists (select 1 from public.fees f where f.id = fee_id and f.student_id = public.my_student_id()));
