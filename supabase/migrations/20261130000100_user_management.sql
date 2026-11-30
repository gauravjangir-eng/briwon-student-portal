-- =====================================================================
-- Admin user management
-- Additive only: no table is dropped, no existing row is changed.
--
-- 1. New mentors get BRI-M-2026-0001 style codes. Existing trainer codes
--    (BRI-TRN-…) stay exactly as they are; codes never change.
-- 2. admin_account_status(): lets an admin see, for each portal account,
--    when the invitation went out, when it was accepted and the last
--    sign-in. Read-only, admin-only. Passwords are never exposed.
-- 3. profiles_guard: an admin cannot change their own role or switch off
--    their own account (prevents locking the academy out by mistake).
-- =====================================================================

-- 1. Mentor codes ------------------------------------------------------
create or replace function public.trainers_assign_code()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.email := lower(trim(new.email));
  if tg_op = 'INSERT' then
    new.trainer_code := public.next_code('mentor', 'BRI-M');
  elsif new.trainer_code is distinct from old.trainer_code then
    raise exception 'Mentor ID cannot be changed';
  end if;
  return new;
end $$;

-- 2. Account / invitation status for the User Management page ----------
create or replace function public.admin_account_status()
returns table (
  profile_id         uuid,
  invited_at         timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at    timestamptz
)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.assert_admin();
  return query
    select u.id, u.invited_at, u.email_confirmed_at, u.last_sign_in_at
      from auth.users u
      join public.profiles p on p.id = u.id;
end $$;
revoke execute on function public.admin_account_status() from public, anon;
grant execute on function public.admin_account_status() to authenticated, service_role;

-- 3. No self lock-out ---------------------------------------------------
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
     or new.id is distinct from old.id then
    raise exception 'You are not allowed to change role, status or email' using errcode = '42501';
  end if;
  return new;
end $$;
