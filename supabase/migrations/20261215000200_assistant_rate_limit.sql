-- Briwon AI rate limit kept in the database, so it holds across every server instance
-- (the old in-memory counter was per instance, so many instances meant many times the limit).
--
-- assistant_rate_check() records one question for the signed-in person and returns true while
-- they are within 40 questions in the last 5 minutes (fixed here, so a caller cannot raise it). Only the caller's own
-- rows are counted (auth.uid()); nobody can read or write the table directly.

create table if not exists public.assistant_requests (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists assistant_requests_profile_time on public.assistant_requests (profile_id, created_at desc);

alter table public.assistant_requests enable row level security;
-- No policies: only the function below (security definer) touches this table.
revoke all on public.assistant_requests from anon, authenticated;

create or replace function public.assistant_rate_check()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_limit constant int := 40;
  v_window constant interval := interval '5 minutes';
  v_recent int;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select count(*) into v_recent from public.assistant_requests
   where profile_id = v_uid and created_at > now() - v_window;
  if v_recent >= v_limit then return false; end if;
  insert into public.assistant_requests (profile_id) values (v_uid);
  -- Keep the table small: now and then drop rows older than a day.
  if random() < 0.02 then
    delete from public.assistant_requests where created_at < now() - interval '1 day';
  end if;
  return true;
end $$;

revoke execute on function public.assistant_rate_check() from public, anon;
grant execute on function public.assistant_rate_check() to authenticated, service_role;
