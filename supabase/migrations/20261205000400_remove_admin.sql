-- =====================================================================
-- Remove admin (and restore)
-- Additive only: no table or column is dropped, no existing row is changed.
--
-- Any admin can remove another admin from Admin -> Users -> Admins.
-- "Remove" switches the admin account off (is_active = false): the person
-- is signed out on their next request and cannot sign in again. The row is
-- kept (audit history stays intact) and can be restored later.
--
-- Rules, enforced in the database (not only in the app):
--   * only an active admin can remove or restore an admin;
--   * an admin cannot remove themselves;
--   * the last active admin can never be removed or demoted;
--   * every removal / restore is written to the audit log.
-- =====================================================================

-- 1. Guard on profiles: as before, plus "never leave the portal with no admin".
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
    -- Switching off or demoting an admin: at least one other active admin must remain.
    if old.role = 'admin' and old.is_active
       and (new.role is distinct from 'admin' or new.is_active is not true) then
      perform 1 from public.profiles
        where role = 'admin' and is_active and id <> old.id
        for update;
      if not found then
        raise exception 'The last admin cannot be removed' using errcode = '42501';
      end if;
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

-- 2. remove_admin(): switch another admin's account off.
create or replace function public.remove_admin(p_profile uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_target public.profiles%rowtype;
  v_others int;
begin
  -- Lock every active admin row first, so two admins removing each other at the same moment
  -- run one after the other (the second then sees it is no longer an admin).
  perform 1 from public.profiles where role = 'admin' and is_active for update;
  perform public.assert_admin();

  if p_profile is null then
    raise exception 'Choose an admin to remove';
  end if;
  if p_profile = auth.uid() then
    raise exception 'You cannot remove yourself as admin' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_profile;
  if not found or v_target.role <> 'admin' then
    raise exception 'This account is not an admin';
  end if;
  if not v_target.is_active then
    raise exception 'This admin has already been removed';
  end if;

  select count(*) into v_others from public.profiles where role = 'admin' and is_active and id <> p_profile;
  if v_others < 1 then
    raise exception 'The last admin cannot be removed' using errcode = '42501';
  end if;

  update public.profiles set is_active = false where id = p_profile;
  perform public.log_action('admin_removed', 'profile', p_profile::text,
    jsonb_build_object('email', v_target.email, 'name', v_target.full_name));
end $$;
revoke execute on function public.remove_admin(uuid) from public, anon;
grant execute on function public.remove_admin(uuid) to authenticated, service_role;

-- 3. restore_admin(): give a removed admin their access back.
create or replace function public.restore_admin(p_profile uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_target public.profiles%rowtype;
begin
  perform public.assert_admin();
  select * into v_target from public.profiles where id = p_profile for update;
  if not found or v_target.role <> 'admin' then
    raise exception 'This account is not an admin';
  end if;
  if v_target.is_active then
    raise exception 'This admin already has access';
  end if;
  update public.profiles set is_active = true where id = p_profile;
  perform public.log_action('admin_restored', 'profile', p_profile::text,
    jsonb_build_object('email', v_target.email, 'name', v_target.full_name));
end $$;
revoke execute on function public.restore_admin(uuid) from public, anon;
grant execute on function public.restore_admin(uuid) to authenticated, service_role;

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';
