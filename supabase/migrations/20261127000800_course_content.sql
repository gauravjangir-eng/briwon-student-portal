-- =====================================================================
-- Course content: learning objectives, module learning resources and
-- online meeting links for class sessions.
-- =====================================================================

alter table public.courses
  add column learning_objectives text[] not null default '{}'
  check (cardinality(learning_objectives) <= 30);

alter table public.class_sessions
  add column meeting_url text
  check (meeting_url is null or meeting_url ~* '^https?://[^\s]+$');

-- Links to videos, readings, slides, repositories etc. for a module.
create table public.module_resources (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.modules (id) on delete cascade,
  title       text not null check (length(trim(title)) between 2 and 150),
  url         text not null check (url ~* '^https?://[^\s]+$'),
  kind        text not null default 'link' check (kind in ('video', 'reading', 'slides', 'repository', 'tool', 'link')),
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now()
);
create index module_resources_module_idx on public.module_resources (module_id);

alter table public.module_resources enable row level security;
-- Same visibility as modules: anyone signed in can read the catalogue, only admins change it.
create policy module_resources_select on public.module_resources for select to authenticated using (true);
create policy module_resources_write on public.module_resources for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
