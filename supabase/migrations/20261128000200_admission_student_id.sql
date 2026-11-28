-- =====================================================================
-- Admission documents are now uploaded by the browser straight to
-- Storage before the admission is saved (so large files never pass
-- through the web server). They go into the new student's folder, so
-- the admission form picks the student's id up front and passes it here.
-- Same function otherwise; p_student_id is optional.
-- =====================================================================
drop function public.admit_student(text, text, text, uuid, uuid, date, text, text, text, numeric, date, text, date);

create function public.admit_student(
  p_full_name text, p_email text, p_phone text, p_course uuid, p_batch uuid,
  p_admission_date date, p_address text, p_emergency_name text, p_emergency_phone text,
  p_fee_amount numeric, p_fee_due date default null, p_status text default 'active',
  p_date_of_birth date default null, p_student_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student public.students;
  v_enrollment uuid;
begin
  perform public.assert_admin();
  if p_fee_amount is null or p_fee_amount < 0 then raise exception 'Fee amount must be zero or more'; end if;

  insert into public.students (id, full_name, email, phone, admission_date, address, emergency_contact_name,
                               emergency_contact_phone, status, date_of_birth, created_by)
  values (coalesce(p_student_id, gen_random_uuid()), trim(p_full_name), p_email, trim(p_phone), coalesce(p_admission_date, current_date), p_address,
          p_emergency_name, p_emergency_phone, coalesce(p_status, 'active'), p_date_of_birth, auth.uid())
  returning * into v_student;

  insert into public.enrollments (student_id, course_id, batch_id, enrolled_on, created_by)
  values (v_student.id, p_course, p_batch, coalesce(p_admission_date, current_date), auth.uid())
  returning id into v_enrollment;

  insert into public.fees (enrollment_id, student_id, total_amount, due_date)
  values (v_enrollment, v_student.id, p_fee_amount, p_fee_due);

  return jsonb_build_object('student_id', v_student.id, 'student_code', v_student.student_code,
                            'enrollment_id', v_enrollment);
end $$;

revoke execute on function public.admit_student(text, text, text, uuid, uuid, date, text, text, text, numeric, date, text, date, uuid) from public, anon;
grant execute on function public.admit_student(text, text, text, uuid, uuid, date, text, text, text, numeric, date, text, date, uuid) to authenticated, service_role;
