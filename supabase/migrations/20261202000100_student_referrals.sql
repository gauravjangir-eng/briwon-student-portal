-- =====================================================================
-- Briwon Academy Portal — Student referrals
--
-- Every student gets a personal referral link (/refer/<code>). A friend
-- who opens it fills a short form; the details land here for the admin
-- to follow up. Any reward to the student is handled offline by the
-- academy, so there is deliberately no amount / reward field anywhere.
--
-- Access:
--   * referral_codes: a student reads only their own code; admins read all.
--     Codes are created by my_referral_code() (security definer), never
--     written directly.
--   * referrals: admins read and update all rows. Students never read the
--     table directly: my_referrals() returns only the friend's name,
--     course, status and date (not their phone, email or the admin note).
--   * The public form inserts through the server with the service role,
--     after rate limiting. anon has no access to either table.
-- =====================================================================

create table public.referral_codes (
  student_id  uuid primary key references public.students (id) on delete cascade,
  code        text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at  timestamptz not null default now()
);

create table public.referrals (
  id                   uuid primary key default gen_random_uuid(),
  referrer_student_id  uuid not null references public.students (id) on delete cascade,
  full_name            text not null check (length(trim(full_name)) between 2 and 120),
  phone                text not null check (phone ~ '^[+\d][\d\s-]{6,18}$'),
  email                text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city                 text check (city is null or length(city) <= 80),
  course_id            uuid references public.courses (id) on delete set null,
  message              text check (message is null or length(message) <= 1000),
  status               text not null default 'new'
                       check (status in ('new', 'contacted', 'joined', 'not_interested')),
  admin_note           text check (admin_note is null or length(admin_note) <= 1000),
  ip_hash              text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index referrals_referrer_idx on public.referrals (referrer_student_id, created_at desc);
create index referrals_status_idx on public.referrals (status, created_at desc);
create index referrals_ip_idx on public.referrals (ip_hash, created_at desc) where ip_hash is not null;
-- The same friend (by phone digits) can be referred only once by the same student.
create unique index referrals_referrer_phone_uniq
  on public.referrals (referrer_student_id, (regexp_replace(phone, '\D', '', 'g')));

create trigger referrals_updated_at before update on public.referrals
  for each row execute function public.set_updated_at();
create trigger referrals_audit after insert or update or delete on public.referrals
  for each row execute function public.audit_trigger();

-- Tell the student when the admin moves their referral forward.
create or replace function public.referrals_notify_status()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_profile uuid;
begin
  if new.status is distinct from old.status and new.status in ('contacted', 'joined') then
    select profile_id into v_profile from public.students where id = new.referrer_student_id;
    perform public.notify(
      v_profile, 'referral',
      case new.status when 'joined' then 'Your referral joined Briwon' else 'We contacted your referral' end,
      format('%s — status: %s', new.full_name, replace(new.status, '_', ' ')),
      '/student/referrals');
  end if;
  return new;
end $$;
revoke execute on function public.referrals_notify_status() from public, anon, authenticated;
create trigger referrals_status_notify after update on public.referrals
  for each row execute function public.referrals_notify_status();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

create policy referral_codes_select on public.referral_codes for select to authenticated
  using (public.is_admin() or student_id = (select public.my_student_id()));
-- No insert/update/delete policies: codes come from my_referral_code() only.

create policy referrals_admin_select on public.referrals for select to authenticated
  using (public.is_admin());
create policy referrals_admin_update on public.referrals for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy referrals_admin_delete on public.referrals for delete to authenticated
  using (public.is_admin());
-- No insert policy: new referrals come only from the public form via the service role.

revoke all on public.referral_codes, public.referrals from anon;
grant select, insert, update, delete on public.referral_codes, public.referrals to authenticated;
grant all on public.referral_codes, public.referrals to service_role;

-- ---------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------

-- The signed-in student's referral code, created on first use.
create or replace function public.my_referral_code()
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student uuid := public.my_student_id();
  v_code text;
  -- No 0/O, 1/I: easy to read out over the phone.
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_student is null then
    raise exception 'Only students have a referral link.' using errcode = 'P0001';
  end if;
  select code into v_code from public.referral_codes where student_id = v_student;
  if v_code is not null then return v_code; end if;
  for attempt in 1..10 loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    begin
      insert into public.referral_codes (student_id, code) values (v_student, v_code);
      return v_code;
    exception when unique_violation then
      -- Either the code was taken or this student got one in a parallel call.
      select code into v_code from public.referral_codes where student_id = v_student;
      if v_code is not null then return v_code; end if;
    end;
  end loop;
  raise exception 'Could not create a referral code. Please try again.' using errcode = 'P0001';
end $$;
revoke execute on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

-- The signed-in student's referrals, without the friend's contact details or admin notes.
create or replace function public.my_referrals()
returns table (id uuid, full_name text, course_name text, status text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.full_name, c.name, r.status, r.created_at
  from public.referrals r
  left join public.courses c on c.id = r.course_id
  where r.referrer_student_id = public.my_student_id()
  order by r.created_at desc
  limit 200;
$$;
revoke execute on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;
