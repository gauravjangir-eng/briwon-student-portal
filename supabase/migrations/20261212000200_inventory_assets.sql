-- =====================================================================
-- H. Inventory and assets (additive)
--
--   assets              each item: tag AST-YYYY-NNNN (server-generated), name, category,
--                       serial number, location, condition, status.
--                       purchase_date, purchase_price, warranty_until and supplier are
--                       OPTIONAL and stay empty ("not recorded") until an admin enters
--                       them from a real bill or warranty card. Nothing is guessed.
--   asset_assignments   who has it (staff or student) or which room / batch, from when,
--                       due back, condition out / in; one open assignment per asset
--   asset_maintenance   repairs and servicing: issue, vendor, status, cost (optional)
--
-- Who sees what (RLS): admins manage everything. A mentor or student sees only the
-- assets currently or previously assigned to them (name, tag, serial, dates,
-- condition), never prices, suppliers or other people's assignments.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.assets (
  id               uuid primary key default gen_random_uuid(),
  asset_tag        text unique,
  name             text not null check (length(trim(name)) between 2 and 150),
  category         text not null check (category in ('laptop', 'desktop', 'projector', 'display', 'network', 'furniture', 'software_license', 'peripheral', 'other')),
  brand_model      text check (brand_model is null or length(brand_model) <= 150),
  serial_number    text check (serial_number is null or length(serial_number) <= 100),
  location         text check (location is null or length(location) <= 150),
  condition        text not null default 'good' check (condition in ('new', 'good', 'fair', 'poor', 'damaged')),
  status           text not null default 'available' check (status in ('available', 'assigned', 'maintenance', 'lost', 'retired')),
  purchase_date    date,
  purchase_price   numeric(12,2) check (purchase_price is null or purchase_price >= 0),
  warranty_until   date,
  supplier         text check (supplier is null or length(supplier) <= 150),
  invoice_ref      text check (invoice_ref is null or length(invoice_ref) <= 100),
  notes            text check (notes is null or length(notes) <= 2000),
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint assets_warranty_ck check (warranty_until is null or purchase_date is null or warranty_until >= purchase_date)
);
create unique index if not exists assets_serial_uq on public.assets (lower(serial_number)) where serial_number is not null;
create index if not exists assets_status_idx on public.assets (status, category);

create table if not exists public.asset_assignments (
  id              uuid primary key default gen_random_uuid(),
  asset_id        uuid not null references public.assets (id) on delete cascade,
  profile_id      uuid references public.profiles (id) on delete restrict,
  holder_name     text,
  batch_id        uuid references public.batches (id) on delete restrict,
  location        text check (location is null or length(location) <= 150),
  assigned_at     timestamptz not null default now(),
  due_back        date,
  condition_out   text not null check (condition_out in ('new', 'good', 'fair', 'poor', 'damaged')),
  returned_at     timestamptz,
  condition_in    text check (condition_in in ('new', 'good', 'fair', 'poor', 'damaged')),
  notes           text check (notes is null or length(notes) <= 1000),
  assigned_by     uuid references public.profiles (id) default auth.uid(),
  received_by     uuid references public.profiles (id),
  constraint asset_assignment_target_ck check (profile_id is not null or batch_id is not null or location is not null)
);
create unique index if not exists asset_assignments_open_uq on public.asset_assignments (asset_id) where returned_at is null;
create index if not exists asset_assignments_profile_idx on public.asset_assignments (profile_id);

create table if not exists public.asset_maintenance (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets (id) on delete cascade,
  issue        text not null check (length(trim(issue)) between 3 and 1000),
  vendor       text check (vendor is null or length(vendor) <= 150),
  status       text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  cost         numeric(12,2) check (cost is null or cost >= 0),
  resolution   text check (resolution is null or length(resolution) <= 1000),
  opened_at    timestamptz not null default now(),
  resolved_at  timestamptz,
  opened_by    uuid references public.profiles (id) default auth.uid()
);
create index if not exists asset_maintenance_asset_idx on public.asset_maintenance (asset_id, opened_at desc);

create or replace function public.assets_before()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.asset_tag := public.next_code('asset', 'AST');
    new.created_by := auth.uid();
    if new.status not in ('available', 'retired') then new.status := 'available'; end if;
  else
    new.asset_tag := old.asset_tag; new.created_by := old.created_by; new.created_at := old.created_at;
    -- 'assigned' and 'maintenance' follow the assignment / repair records
    if current_setting('briwon.asset_internal', true) is distinct from '1' and new.status is distinct from old.status
       and (new.status in ('assigned', 'maintenance') or old.status in ('assigned', 'maintenance')) then
      raise exception 'Use Assign / Return or Maintenance to change this status.' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists assets_before_trg on public.assets;
create trigger assets_before_trg before insert or update on public.assets
  for each row execute function public.assets_before();
drop trigger if exists assets_audit on public.assets;
create trigger assets_audit after insert or update or delete on public.assets
  for each row execute function public.audit_trigger();
drop trigger if exists asset_assignments_audit on public.asset_assignments;
create trigger asset_assignments_audit after insert or update on public.asset_assignments
  for each row execute function public.audit_trigger();
drop trigger if exists asset_maintenance_audit on public.asset_maintenance;
create trigger asset_maintenance_audit after insert or update on public.asset_maintenance
  for each row execute function public.audit_trigger();

alter table public.assets enable row level security;
alter table public.asset_assignments enable row level security;
alter table public.asset_maintenance enable row level security;

drop policy if exists assets_admin on public.assets;
create policy assets_admin on public.assets for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists asset_assignments_select on public.asset_assignments;
create policy asset_assignments_select on public.asset_assignments for select to authenticated
  using (public.is_admin() or profile_id = auth.uid());
drop policy if exists asset_maintenance_admin on public.asset_maintenance;
create policy asset_maintenance_admin on public.asset_maintenance for select to authenticated using (public.is_admin());
-- assignments and maintenance are written only through the functions below

-- Holders see their own equipment without prices or suppliers.
create or replace function public.my_assets()
returns table (asset_tag text, name text, category text, brand_model text, serial_number text, assigned_at timestamptz,
               due_back date, returned_at timestamptz, condition_out text, condition_in text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.asset_tag, a.name, a.category, a.brand_model, a.serial_number, x.assigned_at, x.due_back, x.returned_at, x.condition_out, x.condition_in
  from public.asset_assignments x join public.assets a on a.id = x.asset_id
  where x.profile_id = auth.uid() order by x.returned_at nulls first, x.assigned_at desc;
$$;
revoke execute on function public.my_assets() from public, anon;
grant execute on function public.my_assets() to authenticated;

create or replace function public.assign_asset(p_asset uuid, p_profile uuid, p_batch uuid, p_location text, p_due date, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.assets; v_id uuid; v_name text;
begin
  if not public.is_admin() then raise exception 'Only admins assign assets.' using errcode = '42501'; end if;
  select * into a from public.assets where id = p_asset for update;
  if a.id is null then raise exception 'Asset not found.' using errcode = 'P0001'; end if;
  if a.status <> 'available' then raise exception 'This asset is %: return it or close the repair first.', a.status using errcode = 'P0001'; end if;
  if p_profile is null and p_batch is null and nullif(trim(coalesce(p_location, '')), '') is null then
    raise exception 'Choose a person, a batch or a room.' using errcode = 'P0001';
  end if;
  if p_due is not null and p_due < (now() at time zone 'Asia/Kolkata')::date then raise exception 'The due date is in the past.' using errcode = 'P0001'; end if;
  if p_profile is not null then
    select full_name into v_name from public.profiles where id = p_profile and is_active;
    if v_name is null then raise exception 'That person is not an active user.' using errcode = 'P0001'; end if;
  end if;
  insert into public.asset_assignments (asset_id, profile_id, holder_name, batch_id, location, due_back, condition_out, notes, assigned_by)
  values (a.id, p_profile, v_name, p_batch, nullif(trim(coalesce(p_location, '')), ''), p_due, a.condition, nullif(trim(coalesce(p_notes, '')), ''), auth.uid())
  returning id into v_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'assigned' where id = a.id;
  perform set_config('briwon.asset_internal', '', true);
  if p_profile is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (p_profile, 'general', 'Equipment issued to you', a.name || ' (' || a.asset_tag || ')' || coalesce(', due back ' || p_due, ''), '/account');
  end if;
  return v_id;
end $$;
revoke execute on function public.assign_asset(uuid, uuid, uuid, text, date, text) from public, anon;
grant execute on function public.assign_asset(uuid, uuid, uuid, text, date, text) to authenticated;

create or replace function public.return_asset(p_asset uuid, p_condition text, p_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare x public.asset_assignments;
begin
  if not public.is_admin() then raise exception 'Only admins receive returns.' using errcode = '42501'; end if;
  if p_condition not in ('new', 'good', 'fair', 'poor', 'damaged') then raise exception 'Choose the condition.' using errcode = 'P0001'; end if;
  select * into x from public.asset_assignments where asset_id = p_asset and returned_at is null for update;
  if x.id is null then raise exception 'This asset is not assigned.' using errcode = 'P0001'; end if;
  update public.asset_assignments set returned_at = now(), condition_in = p_condition, received_by = auth.uid(),
    notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes) where id = x.id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'available', condition = p_condition where id = p_asset;
  perform set_config('briwon.asset_internal', '', true);
end $$;
revoke execute on function public.return_asset(uuid, text, text) from public, anon;
grant execute on function public.return_asset(uuid, text, text) to authenticated;

-- Open a repair (asset goes to maintenance) or update / resolve it.
create or replace function public.asset_maintenance_open(p_asset uuid, p_issue text, p_vendor text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.assets; v_id uuid;
begin
  if not public.is_admin() then raise exception 'Only admins log repairs.' using errcode = '42501'; end if;
  select * into a from public.assets where id = p_asset for update;
  if a.id is null then raise exception 'Asset not found.' using errcode = 'P0001'; end if;
  if a.status <> 'available' then raise exception 'Return the asset before sending it for repair.' using errcode = 'P0001'; end if;
  insert into public.asset_maintenance (asset_id, issue, vendor, opened_by) values (a.id, p_issue, nullif(trim(coalesce(p_vendor, '')), ''), auth.uid()) returning id into v_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'maintenance' where id = a.id;
  perform set_config('briwon.asset_internal', '', true);
  return v_id;
end $$;
revoke execute on function public.asset_maintenance_open(uuid, text, text) from public, anon;
grant execute on function public.asset_maintenance_open(uuid, text, text) to authenticated;

create or replace function public.asset_maintenance_close(p_id uuid, p_resolution text, p_cost numeric, p_condition text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.asset_maintenance;
begin
  if not public.is_admin() then raise exception 'Only admins close repairs.' using errcode = '42501'; end if;
  select * into m from public.asset_maintenance where id = p_id for update;
  if m.id is null or m.status = 'resolved' then raise exception 'Repair not found or already closed.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_resolution, ''))) < 3 then raise exception 'Write what was done.' using errcode = 'P0001'; end if;
  if p_condition not in ('new', 'good', 'fair', 'poor', 'damaged') then raise exception 'Choose the condition.' using errcode = 'P0001'; end if;
  update public.asset_maintenance set status = 'resolved', resolution = p_resolution, cost = p_cost, resolved_at = now() where id = p_id;
  perform set_config('briwon.asset_internal', '1', true);
  update public.assets set status = 'available', condition = p_condition where id = m.asset_id;
  perform set_config('briwon.asset_internal', '', true);
end $$;
revoke execute on function public.asset_maintenance_close(uuid, text, numeric, text) from public, anon;
grant execute on function public.asset_maintenance_close(uuid, text, numeric, text) to authenticated;

-- Rollback (manual): drop table public.asset_maintenance, public.asset_assignments, public.assets;
-- drop the functions above (my_assets, assign_asset, return_asset, asset_maintenance_open/close, assets_before).
