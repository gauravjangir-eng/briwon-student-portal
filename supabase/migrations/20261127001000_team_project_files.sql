-- Team projects: one member uploads the file into their own folder, and it
-- is copied onto every member's submission. Let a student read a file that
-- is attached to one of their own project submissions.
create policy "student files read own project submission" on storage.objects for select to authenticated using (
  bucket_id = 'student-files'
  and exists (select 1 from public.project_submissions ps
              where ps.file_path = storage.objects.name and ps.student_id = public.my_student_id()));
