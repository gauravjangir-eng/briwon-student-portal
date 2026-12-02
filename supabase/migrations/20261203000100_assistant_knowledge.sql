-- Briwon Assistant knowledge base entries that an admin can add or edit
-- (Settings → Briwon Assistant). The portal ships with built-in answers in code; a row here with
-- the same slug replaces that answer, and is_active = false hides it. New slugs add new answers.
--
-- Safe to run more than once: only creates what is missing. It does not change or delete any
-- existing table or data.

create table if not exists public.assistant_kb_entries (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title       text not null check (length(trim(title)) between 3 and 200),
  keywords    text[] not null default '{}',
  answer      text not null check (length(trim(answer)) between 3 and 6000),
  audience    text not null default 'all' check (audience in ('all', 'student', 'staff')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) default auth.uid()
);

alter table public.assistant_kb_entries enable row level security;

-- Everyone signed in can read the answers (they hold academy information only, no personal data).
drop policy if exists assistant_kb_read on public.assistant_kb_entries;
create policy assistant_kb_read on public.assistant_kb_entries for select to authenticated using (true);

-- Only admins can add, change or remove answers.
drop policy if exists assistant_kb_admin_write on public.assistant_kb_entries;
create policy assistant_kb_admin_write on public.assistant_kb_entries for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.assistant_kb_entries to authenticated;
grant all on public.assistant_kb_entries to service_role;

-- Every change is written to the audit log, like the other admin tables.
drop trigger if exists assistant_kb_entries_audit on public.assistant_kb_entries;
create trigger assistant_kb_entries_audit after insert or update or delete on public.assistant_kb_entries
  for each row execute function public.audit_trigger();
