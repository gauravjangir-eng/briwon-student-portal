-- =====================================================================
-- Fix: inviting an admitted student failed.
-- Supabase Auth inserts the new user as supabase_auth_admin, which is not
-- a "service call", so students_guard rejected handle_new_user() linking
-- the student record to the new account (profile_id). The invite then
-- returned a 500 and no email was sent.
--
-- Allow exactly that one change: profile_id going from empty to an
-- account whose email matches the student's email. Nothing else.
-- =====================================================================

create or replace function public.students_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_service_call() or public.is_admin() then
    return new;
  end if;
  -- First sign-up link from handle_new_user()
  if old.profile_id is null and new.profile_id is not null
     and (to_jsonb(new) - array['profile_id','updated_at']) = (to_jsonb(old) - array['profile_id','updated_at'])
     and exists (select 1 from public.profiles p where p.id = new.profile_id and p.email = lower(new.email)) then
    return new;
  end if;
  if (to_jsonb(new) - array['phone','address','emergency_contact_name','emergency_contact_phone',
        'skills','portfolio_url','resume_path','photo_path','updated_at'])
     is distinct from
     (to_jsonb(old) - array['phone','address','emergency_contact_name','emergency_contact_phone',
        'skills','portfolio_url','resume_path','photo_path','updated_at']) then
    raise exception 'You can only update your contact details, skills, portfolio and resume' using errcode = '42501';
  end if;
  return new;
end $$;
