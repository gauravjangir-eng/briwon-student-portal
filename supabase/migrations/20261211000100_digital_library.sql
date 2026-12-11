-- =====================================================================
-- E. Digital library (additive)
--
--   library_items          one entry: a file (private bucket) or an external link,
--                          category, course / module / batch it belongs to, tags,
--                          draft → pending_approval → published → archived
--   library_item_versions  every uploaded file version (current one = items.version)
--   library_downloads      who opened what and when (download tracking)
--   bucket library-files   <item_id>/<version>-<file>, private
--
-- Who sees what (RLS):
--   * admin: everything; approves mentor uploads
--   * mentor: published items for everyone / courses they teach, plus their own
--     items; can add items only for courses they teach (or general items);
--     a mentor's item goes to "pending_approval", never straight to published
--   * student: only PUBLISHED items for all students, or for a course / batch
--     they are (or were) enrolled in. Never drafts, never old versions.
-- Files are opened only through record_library_download(), which checks access,
-- logs the download and returns the path; storage RLS checks again.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.library_items (
  id                uuid primary key default gen_random_uuid(),
  title             text not null check (length(trim(title)) between 2 and 150),
  description       text check (description is null or length(description) <= 2000),
  category          text not null default 'notes' check (category in ('notes', 'ebook', 'slides', 'template', 'reference', 'video', 'practice', 'other')),
  course_id         uuid references public.courses (id) on delete restrict,
  module_id         uuid references public.modules (id) on delete set null,
  batch_id          uuid references public.batches (id) on delete restrict,
  tags              text[] not null default '{}',
  source            text not null check (source in ('file', 'link')),
  url               text check (url is null or url ~* '^https?://[^\s]+$'),
  file_path         text,
  file_name         text,
  file_size         bigint,
  mime_type         text,
  version           int not null default 1 check (version >= 1),
  status            text not null default 'draft' check (status in ('draft', 'pending_approval', 'published', 'archived')),
  review_note       text,
  uploaded_by       uuid references public.profiles (id) default auth.uid(),
  uploaded_by_name  text,
  approved_by       uuid references public.profiles (id),
  approved_at       timestamptz,
  published_at      timestamptz,
  download_count    int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint library_source_ck check (
    (source = 'link' and url is not null and file_path is null) or
    (source = 'file' and file_path is not null and url is null)),
  constraint library_batch_course_ck check (batch_id is null or course_id is not null),
  constraint library_tags_ck check (cardinality(tags) <= 10)
);
create index if not exists library_items_course_idx on public.library_items (course_id, status);
create index if not exists library_items_batch_idx on public.library_items (batch_id);
create index if not exists library_items_search_idx on public.library_items using gin (to_tsvector('simple', title || ' ' || coalesce(description, '')));

create table if not exists public.library_item_versions (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.library_items (id) on delete cascade,
  version      int not null,
  file_path    text not null,
  file_name    text,
  file_size    bigint,
  mime_type    text,
  change_note  text check (change_note is null or length(change_note) <= 300),
  uploaded_by  uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  unique (item_id, version)
);

create table if not exists public.library_downloads (
  id          bigint generated always as identity primary key,
  item_id     uuid not null references public.library_items (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  version     int not null,
  created_at  timestamptz not null default now()
);
create index if not exists library_downloads_item_idx on public.library_downloads (item_id, created_at desc);
create index if not exists library_downloads_profile_idx on public.library_downloads (profile_id, created_at desc);

-- Course ids a student is or was enrolled in.
create or replace function public.my_enrolled_course_ids()
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct b.course_id), '{}') from public.enrollments e join public.batches b on b.id = e.batch_id
  where e.student_id = public.my_student_id() and e.status in ('active', 'completed');
$$;
revoke execute on function public.my_enrolled_course_ids() from public, anon;
grant execute on function public.my_enrolled_course_ids() to authenticated;

-- Can the caller see this item? (used by RLS, storage and the download RPC)
create or replace function public.can_see_library_item(i public.library_items)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_admin()
    or (public.is_staff() and (i.uploaded_by = auth.uid()
        or (i.status = 'published' and (i.course_id is null or i.course_id = any (public.my_taught_course_ids())))))
    or (public.my_student_id() is not null and i.status = 'published'
        and (i.course_id is null or i.course_id = any (public.my_enrolled_course_ids()))
        and (i.batch_id is null or i.batch_id = any (public.my_enrolled_batch_ids())));
$$;
revoke execute on function public.can_see_library_item(public.library_items) from public, anon;

create or replace function public.can_edit_library_item(i public.library_items)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_admin()
    or (public.is_staff() and i.uploaded_by = auth.uid() and i.status in ('draft', 'pending_approval')
        and (i.course_id is null or i.course_id = any (public.my_taught_course_ids())));
$$;
revoke execute on function public.can_edit_library_item(public.library_items) from public, anon;

-- Rules on insert / update that RLS alone cannot express.
create or replace function public.library_items_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_service_call() then new.updated_at := now(); return new; end if;
  -- record_library_download() only bumps the counter
  if tg_op = 'UPDATE' and current_setting('briwon.library_counter', true) = '1' then
    new := old; new.download_count := old.download_count + 1; return new;
  end if;
  if new.module_id is not null and not exists (select 1 from public.modules m where m.id = new.module_id and m.course_id = new.course_id) then
    raise exception 'The module must belong to the chosen course.' using errcode = 'P0001';
  end if;
  if new.batch_id is not null and not exists (select 1 from public.batches b where b.id = new.batch_id and b.course_id = new.course_id) then
    raise exception 'The batch must belong to the chosen course.' using errcode = 'P0001';
  end if;
  if new.source = 'file' and new.file_path not like new.id::text || '/%' then
    raise exception 'File is not in this item''s folder.' using errcode = 'P0001';
  end if;
  new.tags := (select coalesce(array_agg(distinct lower(trim(t))), '{}') from unnest(new.tags) t where length(trim(t)) between 1 and 30);
  if tg_op = 'INSERT' then
    new.uploaded_by := auth.uid();
    new.uploaded_by_name := (select full_name from public.profiles where id = auth.uid());
    new.download_count := 0; new.version := 1; new.approved_by := null; new.approved_at := null; new.published_at := null;
  else
    new.id := old.id; new.uploaded_by := old.uploaded_by; new.uploaded_by_name := old.uploaded_by_name;
    new.download_count := old.download_count; new.created_at := old.created_at;
    if new.version <> old.version and new.version <> old.version + 1 then
      raise exception 'Upload a new version with the version button.' using errcode = 'P0001';
    end if;
  end if;
  if not public.is_admin() then
    -- mentors: draft or send for approval only; never publish, archive or approve
    if new.status not in ('draft', 'pending_approval') then
      raise exception 'An admin publishes library items.' using errcode = '42501';
    end if;
    if new.course_id is not null and not (new.course_id = any (public.my_taught_course_ids())) then
      raise exception 'You can add items only for courses you teach.' using errcode = '42501';
    end if;
    new.approved_by := case when tg_op = 'UPDATE' then old.approved_by end;
    new.approved_at := case when tg_op = 'UPDATE' then old.approved_at end;
    new.published_at := case when tg_op = 'UPDATE' then old.published_at end;
    new.review_note := case when tg_op = 'UPDATE' then old.review_note end;
  elsif new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.approved_by := auth.uid(); new.approved_at := now(); new.published_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists library_items_guard_trg on public.library_items;
create trigger library_items_guard_trg before insert or update on public.library_items
  for each row execute function public.library_items_guard();

-- Version 1 history row + notify on publish / review.
create or replace function public.library_items_after()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' and new.source = 'file' then
    insert into public.library_item_versions (item_id, version, file_path, file_name, file_size, mime_type, change_note, uploaded_by)
    values (new.id, 1, new.file_path, new.file_name, new.file_size, new.mime_type, 'First upload', new.uploaded_by)
    on conflict (item_id, version) do nothing;
  elsif tg_op = 'UPDATE' and new.source = 'file' and new.version = old.version + 1 then
    insert into public.library_item_versions (item_id, version, file_path, file_name, file_size, mime_type, change_note, uploaded_by)
    values (new.id, new.version, new.file_path, new.file_name, new.file_size, new.mime_type, nullif(current_setting('briwon.library_note', true), ''), auth.uid())
    on conflict (item_id, version) do nothing;
  end if;
  if new.status = 'pending_approval' and (tg_op = 'INSERT' or old.status <> 'pending_approval') then
    insert into public.notifications (recipient_id, type, title, body, link)
    select p.id, 'general', 'Library item to review', left(new.title, 150), '/library/' || new.id
    from public.profiles p where p.role = 'admin' and p.is_active;
  end if;
  if tg_op = 'UPDATE' and new.uploaded_by is not null and new.uploaded_by <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000')
     and old.status = 'pending_approval' and new.status in ('published', 'draft') then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (new.uploaded_by, 'general',
      case when new.status = 'published' then 'Library item published' else 'Library item sent back' end,
      left(new.title || coalesce(': ' || new.review_note, ''), 200), '/library/' || new.id);
  end if;
  return null;
end $$;
drop trigger if exists library_items_after_trg on public.library_items;
create trigger library_items_after_trg after insert or update on public.library_items
  for each row execute function public.library_items_after();

drop trigger if exists library_items_audit on public.library_items;
create trigger library_items_audit after insert or delete on public.library_items
  for each row execute function public.audit_trigger();
-- downloads only bump the counter: not audited (the download log has them)
drop trigger if exists library_items_audit_upd on public.library_items;
create trigger library_items_audit_upd after update on public.library_items
  for each row when (old.download_count is not distinct from new.download_count)
  execute function public.audit_trigger();

alter table public.library_items enable row level security;
alter table public.library_item_versions enable row level security;
alter table public.library_downloads enable row level security;

drop policy if exists library_items_select on public.library_items;
create policy library_items_select on public.library_items for select to authenticated
  using (public.can_see_library_item(library_items));
drop policy if exists library_items_insert on public.library_items;
create policy library_items_insert on public.library_items for insert to authenticated
  with check (public.is_staff());
drop policy if exists library_items_update on public.library_items;
create policy library_items_update on public.library_items for update to authenticated
  using (public.can_edit_library_item(library_items)) with check (public.is_staff());
drop policy if exists library_items_delete on public.library_items;
create policy library_items_delete on public.library_items for delete to authenticated
  using (public.is_admin() or (uploaded_by = auth.uid() and status = 'draft' and download_count = 0));

-- Old versions: staff who can see the item. Students never see version history.
drop policy if exists library_versions_select on public.library_item_versions;
create policy library_versions_select on public.library_item_versions for select to authenticated
  using (public.is_staff() and exists (select 1 from public.library_items i where i.id = item_id));

-- Download log: admins all, mentors for their own uploads, students their own rows.
drop policy if exists library_downloads_select on public.library_downloads;
create policy library_downloads_select on public.library_downloads for select to authenticated
  using (public.is_admin() or profile_id = auth.uid()
     or exists (select 1 from public.library_items i where i.id = item_id and i.uploaded_by = auth.uid()));

-- Upload a new file version (keeps the old file and its history row).
create or replace function public.add_library_version(p_item uuid, p_path text, p_name text, p_size bigint, p_mime text, p_note text)
returns int language plpgsql security invoker set search_path = public, pg_temp as $$
declare v int;
begin
  perform set_config('briwon.library_note', left(coalesce(p_note, ''), 300), true);
  update public.library_items set version = version + 1, file_path = p_path, file_name = p_name, file_size = p_size, mime_type = p_mime
   where id = p_item and source = 'file' returning version into v;
  if v is null then raise exception 'Item not found, not a file, or you cannot change it.' using errcode = 'P0001'; end if;
  return v;
end $$;
grant execute on function public.add_library_version(uuid, text, text, bigint, text, text) to authenticated;

-- Opens an item: checks access, logs the download, returns the file path or link.
create or replace function public.record_library_download(p_item uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.library_items;
begin
  select * into i from public.library_items where id = p_item;
  if i.id is null or not public.can_see_library_item(i) then
    raise exception 'Item not found or not available to you.' using errcode = '42501';
  end if;
  insert into public.library_downloads (item_id, profile_id, version) values (i.id, auth.uid(), i.version);
  perform set_config('briwon.library_counter', '1', true);
  update public.library_items set download_count = download_count + 1 where id = i.id;
  perform set_config('briwon.library_counter', '', true);
  return jsonb_build_object('source', i.source, 'url', i.url, 'path', i.file_path);
end $$;
revoke execute on function public.record_library_download(uuid) from public, anon;
grant execute on function public.record_library_download(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: private bucket, path <item_id>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('library-files', 'library-files', false, 10485760, array[
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/zip', 'application/x-zip-compressed',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

-- Read: current file of an item the caller can see; staff can also read older versions.
drop policy if exists "library files read" on storage.objects;
create policy "library files read" on storage.objects for select to authenticated using (
  bucket_id = 'library-files' and (
    exists (select 1 from public.library_items i where i.file_path = name)
    or (public.is_staff() and owner_id = auth.uid()::text)  -- own upload, before the item row exists
    or (public.is_staff() and exists (select 1 from public.library_item_versions v where v.file_path = name))));
-- Upload: staff only, into a folder named by an item id (the item row is created
-- right after the upload, so the folder may not exist yet).
drop policy if exists "library files upload" on storage.objects;
create policy "library files upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'library-files' and public.is_staff() and public.try_uuid((storage.foldername(name))[1]) is not null);

-- Rollback (manual): drop table public.library_downloads, public.library_item_versions, public.library_items;
-- drop triggers/functions add_library_version, record_library_download, can_see_library_item, can_edit_library_item,
-- library_items_guard, library_items_after, my_enrolled_course_ids; delete bucket 'library-files' when empty.
