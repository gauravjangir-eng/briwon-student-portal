-- =====================================================================
-- Usernames, admin-generated logins and one-device sign-in
-- Additive only: no table is dropped and no existing record is removed.
--
-- 1. profiles.username: every account gets a unique, auto-generated
--    username (e.g. rahul.sharma, rahul.sharma2). People can sign in
--    with it instead of their email. Only an admin can change it.
-- 2. profiles.must_change_password: set when an admin generates a
--    password, so the person is asked to choose their own after signing in.
-- 3. One device per account (students and mentors; admins are exempt):
--    - account_devices: the one device an account is bound to (a SHA-256
--      hash of a random browser cookie, never the cookie itself).
--    - device_requests: sign-ins from another device wait here until an
--      admin approves (moves the account to that device) or rejects.
--    - claim_device(): called by the app on sign-in and on every page.
--    - approve / reject / reset are admin-only functions.
--    - academy_settings.single_device_login switches the rule on/off.
-- RLS stays on. Users can read only their own device row; all writes go
-- through the security-definer functions below.
-- =====================================================================

-- 1. Usernames -----------------------------------------------------------
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists must_change_password boolean not null default false;

do $$ begin
  alter table public.profiles add constraint profiles_username_format
    check (username is null or username ~ '^[a-z0-9][a-z0-9._]{2,31}$');
exception when duplicate_object then null; end $$;

create unique index if not exists profiles_username_key on public.profiles (username);

/** A free username from a person's name (first.last), falling back to the email's first part. */
create or replace function public.make_username(p_name text, p_email text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_parts text[];
  v_base  text;
  v_try   text;
  i       int := 1;
begin
  v_parts := array_remove(regexp_split_to_array(
    trim(regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9 ]+', '', 'g')), '\s+'), '');
  if coalesce(array_length(v_parts, 1), 0) >= 2 then
    v_base := v_parts[1] || '.' || v_parts[array_length(v_parts, 1)];
  elsif coalesce(array_length(v_parts, 1), 0) = 1 then
    v_base := v_parts[1];
  end if;
  if v_base is null or length(v_base) < 3 then
    v_base := regexp_replace(lower(split_part(coalesce(p_email, ''), '@', 1)), '[^a-z0-9._]+', '', 'g');
  end if;
  v_base := regexp_replace(regexp_replace(left(coalesce(v_base, ''), 24), '^[._]+', ''), '[._]+$', '');
  if length(v_base) < 3 then v_base := 'user'; end if;

  v_try := v_base;
  while exists (select 1 from public.profiles where username = v_try) loop
    i := i + 1;
    v_try := v_base || case when i < 1000 then i::text else floor(random() * 1000000)::int::text end;
  end loop;
  return v_try;
end $$;
revoke execute on function public.make_username(text, text) from public, anon, authenticated;

create or replace function public.profiles_set_username()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.username is not null then
    new.username := lower(trim(new.username));
  end if;
  if new.username is null or new.username = '' then
    new.username := public.make_username(new.full_name, new.email);
  end if;
  return new;
end $$;

drop trigger if exists profiles_set_username on public.profiles;
create trigger profiles_set_username before insert or update of username on public.profiles
  for each row execute function public.profiles_set_username();

-- Existing accounts get a username now (one row at a time so each sees the previous ones).
do $$
declare r record;
begin
  for r in select id, full_name, email from public.profiles where username is null order by created_at loop
    update public.profiles set username = public.make_username(r.full_name, r.email) where id = r.id;
  end loop;
end $$;

-- Guard: as before, plus only an admin (or the service role) can change a username.
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_service_call() then
    return new;
  end if;
  if public.is_admin() then
    if old.id = auth.uid()
       and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
      raise exception 'You cannot change your own role or deactivate your own account' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email
     or new.username is distinct from old.username
     or new.id is distinct from old.id then
    raise exception 'You are not allowed to change role, status, email or username' using errcode = '42501';
  end if;
  return new;
end $$;

-- 2. One-device sign-in -------------------------------------------------
alter table public.academy_settings add column if not exists single_device_login boolean not null default true;

create table if not exists public.account_devices (
  profile_id   uuid primary key references public.profiles (id) on delete cascade,
  device_hash  text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  label        text not null default 'Unknown device',
  bound_at     timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.device_requests (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  label       text not null default 'Unknown device',
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid
);
create unique index if not exists device_requests_one_pending on public.device_requests (profile_id, device_hash) where status = 'pending';
create index if not exists device_requests_pending_idx on public.device_requests (created_at desc) where status = 'pending';

alter table public.account_devices enable row level security;
alter table public.device_requests enable row level security;

drop policy if exists account_devices_select on public.account_devices;
create policy account_devices_select on public.account_devices for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists device_requests_select on public.device_requests;
create policy device_requests_select on public.device_requests for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));
-- No insert/update/delete policies: writes happen only inside the functions below.

revoke all on public.account_devices, public.device_requests from anon;
grant select on public.account_devices, public.device_requests to authenticated;
grant all on public.account_devices, public.device_requests to service_role;

/**
 * Called by the app with a hash of the browser's device cookie.
 *   'exempt'   admin, or the rule is switched off in Settings
 *   'bound'    first device: this account is now bound to it
 *   'ok'       this is the account's device
 *   'blocked'  another device is bound; with p_request = true a request for the admin is filed
 *   'inactive' no active profile
 */
create or replace function public.claim_device(p_device text, p_label text default null, p_request boolean default false)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
  v_name  text;
  v_on    boolean;
  v_label text := left(coalesce(nullif(trim(p_label), ''), 'Unknown device'), 80);
  d       public.account_devices%rowtype;
  v_new   boolean;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select role, coalesce(nullif(full_name, ''), email) into v_role, v_name from public.profiles where id = v_uid and is_active;
  if v_role is null then return 'inactive'; end if;
  select single_device_login into v_on from public.academy_settings where id = 1;
  if v_role = 'admin' or not coalesce(v_on, true) then return 'exempt'; end if;

  if p_device is null or p_device !~ '^[0-9a-f]{64}$' then
    return 'blocked';
  end if;

  select * into d from public.account_devices where profile_id = v_uid;
  if not found then
    insert into public.account_devices (profile_id, device_hash, label, last_seen_at)
    values (v_uid, p_device, v_label, now())
    on conflict (profile_id) do nothing;
    if found then return 'bound'; end if;
    select * into d from public.account_devices where profile_id = v_uid;  -- lost a race: compare with the winner
  end if;

  if d.device_hash = p_device then
    if d.last_seen_at is null or d.last_seen_at < now() - interval '10 minutes' then
      update public.account_devices set last_seen_at = now(), label = v_label where profile_id = v_uid;
    end if;
    return 'ok';
  end if;

  if p_request then
    insert into public.device_requests (profile_id, device_hash, label)
    values (v_uid, p_device, v_label)
    on conflict (profile_id, device_hash) where status = 'pending' do update set label = excluded.label, created_at = now()
    returning (xmax = 0) into v_new;
    if v_new then
      insert into public.notifications (recipient_id, type, title, body, link)
      select p.id, 'device_request', 'New device sign-in request',
             format('%s wants to sign in on %s.', v_name, v_label), '/admin/users?tab=devices'
        from public.profiles p where p.role = 'admin' and p.is_active;
    end if;
  end if;
  return 'blocked';
end $$;
revoke execute on function public.claim_device(text, text, boolean) from public, anon;
grant execute on function public.claim_device(text, text, boolean) to authenticated;

/** Admin: approve (account moves to the requested device, the old one is signed out) or reject. */
create or replace function public.decide_device_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.device_requests%rowtype;
begin
  perform public.assert_admin();
  select * into r from public.device_requests where id = p_request for update;
  if not found or r.status <> 'pending' then
    raise exception 'This request was already handled' using errcode = 'P0001';
  end if;
  update public.device_requests
     set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now(), decided_by = auth.uid()
   where id = r.id;
  if p_approve then
    insert into public.account_devices (profile_id, device_hash, label, bound_at, last_seen_at)
    values (r.profile_id, r.device_hash, r.label, now(), null)
    on conflict (profile_id) do update
      set device_hash = excluded.device_hash, label = excluded.label, bound_at = now(), last_seen_at = null;
    -- Other waiting requests for this account are no longer needed.
    update public.device_requests set status = 'rejected', decided_at = now(), decided_by = auth.uid()
     where profile_id = r.profile_id and status = 'pending';
    perform public.notify(r.profile_id, 'device_approved', 'New device approved',
      format('You can now sign in on %s. Your previous device has been signed out.', r.label), null);
  end if;
  perform public.log_action(case when p_approve then 'device_approved' else 'device_rejected' end,
    'auth_user', r.profile_id::text, jsonb_build_object('device', r.label));
end $$;
revoke execute on function public.decide_device_request(uuid, boolean) from public, anon;
grant execute on function public.decide_device_request(uuid, boolean) to authenticated;

/** Admin: unbind an account, so the next device it signs in on becomes its device. */
create or replace function public.reset_account_device(p_profile uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.assert_admin();
  delete from public.account_devices where profile_id = p_profile;
  update public.device_requests set status = 'rejected', decided_at = now(), decided_by = auth.uid()
   where profile_id = p_profile and status = 'pending';
  perform public.log_action('device_reset', 'auth_user', p_profile::text, '{}'::jsonb);
end $$;
revoke execute on function public.reset_account_device(uuid) from public, anon;
grant execute on function public.reset_account_device(uuid) to authenticated;
