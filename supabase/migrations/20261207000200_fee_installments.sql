-- =====================================================================
-- Manual fees: installment plan (due dates) for a student's fee record
--
-- Additive only. Creates one NEW table (fee_installments) with RLS, a
-- guard trigger and the standard audit trigger. No existing table, column
-- or row is changed. Safe to run more than once.
--
-- There is NO payment gateway. An installment is only a planned amount
-- and due date entered by an admin. Money received is still recorded
-- only as a manual payment record (payment_records) by an admin; the
-- portal works out which installments that money covers.
--
-- Rules (enforced in the database):
--   * only admins add, change or remove installments (audit-logged);
--   * the installments of a fee can never add up to more than the fee
--     still payable (total minus waiver);
--   * the student sees their own installment plan; trainers see none.
--
-- Rollback: drop table public.fee_installments (planning data only;
-- fees and payments are untouched).
-- =====================================================================

create table if not exists public.fee_installments (
  id          uuid primary key default gen_random_uuid(),
  fee_id      uuid not null references public.fees (id),
  position    int not null check (position between 1 and 60),
  label       text check (label is null or length(trim(label)) between 1 and 80),
  amount      numeric(12,2) not null check (amount > 0),
  due_date    date not null,
  notes       text check (notes is null or length(notes) <= 500),
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (fee_id, position)
);
create index if not exists fee_installments_fee_idx on public.fee_installments (fee_id, due_date);
create index if not exists fee_installments_due_idx on public.fee_installments (due_date);

alter table public.fee_installments enable row level security;
grant select, insert, update, delete on public.fee_installments to authenticated;
grant all on public.fee_installments to service_role;

drop policy if exists fee_installments_select on public.fee_installments;
create policy fee_installments_select on public.fee_installments for select to authenticated using (
  (select public.is_admin())
  or exists (select 1 from public.fees f where f.id = fee_id and f.student_id = (select public.my_student_id()))
);
drop policy if exists fee_installments_admin_write on public.fee_installments;
create policy fee_installments_admin_write on public.fee_installments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Plan total may not exceed what is payable.
create or replace function public.fee_installments_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_payable numeric; v_planned numeric;
begin
  new.updated_at := now();
  select total_amount - waived_amount into v_payable from public.fees where id = new.fee_id for update;
  if v_payable is null then
    raise exception 'Fee record not found' using errcode = '23503';
  end if;
  select coalesce(sum(amount), 0) into v_planned from public.fee_installments
   where fee_id = new.fee_id and id is distinct from new.id;
  if v_planned + new.amount > v_payable then
    raise exception 'Installments (%) would exceed the payable fee (%)', v_planned + new.amount, v_payable
      using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.fee_installments_guard() from public, anon, authenticated;
drop trigger if exists fee_installments_guard on public.fee_installments;
create trigger fee_installments_guard before insert or update on public.fee_installments
  for each row execute function public.fee_installments_guard();

drop trigger if exists fee_installments_audit on public.fee_installments;
create trigger fee_installments_audit after insert or update or delete on public.fee_installments
  for each row execute function public.audit_trigger();

notify pgrst, 'reload schema';
