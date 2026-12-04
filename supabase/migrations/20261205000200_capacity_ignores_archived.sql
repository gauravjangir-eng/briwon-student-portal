-- =====================================================================
-- Batch capacity: archived students no longer take a seat
--
-- Archiving a student (Student records -> Archive) keeps their enrollment
-- row for history, but it still counted toward the batch capacity, so a
-- batch could show "full" even after students left and no new student
-- could be added or approved from Join requests.
--
-- Only replaces the enrollments_validate() check. No data is changed.
-- Safe to run more than once.
-- =====================================================================
create or replace function public.enrollments_validate()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  b public.batches;
  v_count int;
begin
  select * into b from public.batches where id = new.batch_id;
  if b.course_id <> new.course_id then
    raise exception 'Batch % does not belong to the selected course', b.code;
  end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active' or old.batch_id <> new.batch_id) then
    if b.status in ('completed', 'cancelled') then
      raise exception 'Batch % is %, choose another batch', b.code, b.status;
    end if;
    select count(*) into v_count
      from public.enrollments e
      join public.students s on s.id = e.student_id
     where e.batch_id = new.batch_id and e.status = 'active' and e.id <> new.id
       and s.archived_at is null;
    if v_count >= b.capacity then
      raise exception 'Batch % is full (capacity %)', b.code, b.capacity;
    end if;
  end if;
  return new;
end $$;
