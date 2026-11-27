-- =====================================================================
-- Public verification by certificate number now also needs the holder's
-- name, and is rate limited.
--
-- Certificate numbers are sequential, so number-only lookup let anyone
-- list every holder's name. The number+name check runs only through the
-- portal's server (service role), which records each attempt (with a
-- hashed IP, never the raw address) and refuses too many in a short time.
-- The QR link keeps working on its own: its token is a random UUID that
-- cannot be guessed.
-- =====================================================================

drop function if exists public.certificate_token_by_number(text);

create table public.certificate_verification_attempts (
  id                  bigint generated always as identity primary key,
  ip_hash             text not null,
  certificate_number  text not null,
  success             boolean not null,
  created_at          timestamptz not null default now()
);
create index certificate_verification_attempts_ip_idx on public.certificate_verification_attempts (ip_hash, created_at desc);
create index certificate_verification_attempts_number_idx on public.certificate_verification_attempts (certificate_number, created_at desc);
-- Service role only: RLS on, no policies.
alter table public.certificate_verification_attempts enable row level security;

create or replace function public.normalize_person_name(p text)
returns text language sql immutable as $$
  select lower(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

-- Returns the public certificate fields only when both the number and the holder's name match.
create or replace function public.verify_certificate_by_number(p_number text, p_name text)
returns table (certificate_number text, student_name text, course_name text, completion_date date, grade text, status text)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.certificate_number, s.full_name, co.name, c.completion_date, c.grade, c.status
  from public.certificates c
  join public.students s on s.id = c.student_id
  join public.courses co on co.id = c.course_id
  where c.certificate_number = upper(trim(p_number))
    and c.status in ('approved', 'revoked')
    and public.normalize_person_name(s.full_name) = public.normalize_person_name(p_name);
$$;
revoke execute on function public.verify_certificate_by_number(text, text) from public, anon, authenticated;
grant execute on function public.verify_certificate_by_number(text, text) to service_role;
