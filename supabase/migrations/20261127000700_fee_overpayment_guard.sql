-- =====================================================================
-- Fees: never credit more than the fee.
-- Payments and waivers were each checked only against the total, so a
-- fully waived fee could still take payments, and a waiver could be
-- applied on top of payments already made.
-- Rule: paid (non-void) + waived <= total.
-- =====================================================================

create or replace function public.fee_paid_total(p_fee uuid)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(amount), 0) from public.payment_records where fee_id = p_fee and not is_void;
$$;
revoke execute on function public.fee_paid_total(uuid) from public, anon, authenticated;

create or replace function public.payments_within_balance()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  f public.fees;
  v_balance numeric;
begin
  select * into f from public.fees where id = new.fee_id for update;
  if f.id is null then raise exception 'Fee record not found'; end if;
  v_balance := f.total_amount - f.waived_amount - public.fee_paid_total(f.id);
  if new.amount > v_balance then
    raise exception 'Payment of % is more than the balance due (%)', new.amount, greatest(v_balance, 0)
      using errcode = '23514';
  end if;
  return new;
end $$;
create trigger payments_within_balance before insert on public.payment_records
  for each row execute function public.payments_within_balance();

create or replace function public.fees_within_total()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.waived_amount is distinct from old.waived_amount or new.total_amount is distinct from old.total_amount then
    if new.waived_amount + public.fee_paid_total(new.id) > new.total_amount then
      raise exception 'Payments plus waiver would be more than the total fee'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger fees_within_total before update on public.fees
  for each row execute function public.fees_within_total();
