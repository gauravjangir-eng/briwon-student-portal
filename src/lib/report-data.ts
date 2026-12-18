import "server-only";
import type { Supa } from "@/lib/queries";
import { searchTerm, settings } from "@/lib/queries";
import { nextStep, reasons, TODAY_LABEL, type ReportRow } from "@/lib/student-report-rules";
import { todayInAcademy } from "@/lib/utils";

export type Row = Record<string, unknown>;
export type ReportFilters = { batch: string | null; from: string | null; to: string | null; fromDay: string | null; toDay: string | null; q: string | null; status: string | null };

/**
 * Rows for a report, read with the CALLER's session: row-level security decides which
 * rows come back (a mentor only their batches, a student only their own records).
 * Column limits per role are applied afterwards by scopeColumns() in lib/reports.ts.
 */
export async function reportRows(supabase: Supa, report: string, f: ReportFilters): Promise<Row[] | null> {
  const { batch, from, to } = f;
  let rows: Row[] = [];
  switch (report) {
    case "students": {
      let q = supabase.from("students").select("student_code, full_name, email, phone, status, admission_date, archived_at, enrollments(status, batch_id, batches(code), courses(name))").order("student_code");
      const t = searchTerm(f.q ?? undefined);
      if (t) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,student_code.ilike.%${t}%`);
      if (f.status) q = q.eq("status", f.status);
      const { data } = await q;
      rows = (data ?? []).filter((s) => !batch || s.enrollments.some((e) => e.batch_id === batch)).map((s) => {
        const e = s.enrollments.find((x) => x.status === "active") ?? s.enrollments[0];
        return { student_id: s.student_code, name: s.full_name, email: s.email, phone: s.phone, status: s.status, admission_date: s.admission_date, course: e?.courses?.name, batch: e?.batches?.code, archived: s.archived_at ? "yes" : "no" };
      });
      break;
    }
    case "attendance": {
      let q = supabase.from("attendance").select("status, source, check_in_at, distance_m, students(student_code, full_name), class_sessions!inner(starts_at, title, batch_id, batches(code))").order("created_at").limit(20000);
      if (batch) q = q.eq("class_sessions.batch_id", batch);
      if (from) q = q.gte("class_sessions.starts_at", from);
      if (to) q = q.lte("class_sessions.starts_at", to);
      const { data } = await q;
      rows = (data ?? []).map((a) => ({ session_start: a.class_sessions.starts_at, batch: a.class_sessions.batches?.code, session: a.class_sessions.title, student_id: a.students?.student_code, name: a.students?.full_name, status: a.status, source: a.source, check_in_at: a.check_in_at, distance_m: a.distance_m }));
      break;
    }
    case "attendance-summary": {
      let q = supabase.from("enrollments").select("student_id, batch_id, students(student_code, full_name), batches(code)").eq("status", "active");
      if (batch) q = q.eq("batch_id", batch);
      const { data } = await q;
      rows = await Promise.all((data ?? []).map(async (e) => {
        const { data: s } = await supabase.rpc("attendance_summary", { p_student: e.student_id, p_batch: e.batch_id });
        const m = s as { total: number; present: number; late: number; absent: number; excused: number; pct: number } | null;
        return { student_id: e.students?.student_code, name: e.students?.full_name, batch: e.batches?.code, classes: m?.total, present: m?.present, late: m?.late, absent: m?.absent, excused: m?.excused, attendance_pct: m?.pct };
      }));
      break;
    }
    case "submissions": {
      let q = supabase.from("submissions").select("status, submitted_at, first_submitted_at, original_deadline, is_late, attempt, marks, reviewed_at, students(student_code, full_name), assignments!inner(title, max_marks, batch_id, batches(code))").limit(20000);
      if (batch) q = q.eq("assignments.batch_id", batch);
      if (from) q = q.gte("submitted_at", from);
      if (to) q = q.lte("submitted_at", to);
      const { data } = await q;
      rows = (data ?? []).map((s) => ({ batch: s.assignments.batches?.code, assignment: s.assignments.title, student_id: s.students?.student_code, name: s.students?.full_name, deadline: s.original_deadline, first_submitted_at: s.first_submitted_at, last_submitted_at: s.submitted_at, late: s.is_late ? "yes" : "no", attempt: s.attempt, marks: s.marks, max_marks: s.assignments.max_marks, status: s.status, reviewed_at: s.reviewed_at }));
      break;
    }
    case "fees": {
      let q = supabase.from("fees").select("total_amount, amount_paid, waived_amount, waiver_reason, status, due_date, students(student_code, full_name), enrollments!inner(batch_id, batches(code), courses(name))");
      if (batch) q = q.eq("enrollments.batch_id", batch);
      const { data } = await q;
      rows = (data ?? []).map((f) => ({ student_id: f.students?.student_code, name: f.students?.full_name, course: f.enrollments.courses?.name, batch: f.enrollments.batches?.code, total: f.total_amount, paid: f.amount_paid, waived: f.waived_amount, balance: Math.max(0, Number(f.total_amount) - Number(f.amount_paid) - Number(f.waived_amount)), status: f.status, due_date: f.due_date, waiver_reason: f.waiver_reason }));
      break;
    }
    case "payments": {
      let q = supabase.from("payment_records").select("receipt_number, paid_on, amount, method, reference_number, is_void, void_reason, fees(students(student_code, full_name))").order("paid_on");
      if (f.fromDay) q = q.gte("paid_on", f.fromDay);
      if (f.toDay) q = q.lte("paid_on", f.toDay);
      const { data } = await q;
      rows = (data ?? []).map((p) => ({ receipt: p.receipt_number, paid_on: p.paid_on, student_id: p.fees?.students?.student_code, name: p.fees?.students?.full_name, amount: p.amount, method: p.method, reference: p.reference_number, void: p.is_void ? "yes" : "no", void_reason: p.void_reason }));
      break;
    }
    case "certificates": {
      const { data } = await supabase.from("certificates").select("certificate_number, status, grade, overall_pct, completion_date, approved_at, students(student_code, full_name), courses(name)").order("approved_at");
      rows = (data ?? []).map((c) => ({ certificate_number: c.certificate_number, student_id: c.students?.student_code, name: c.students?.full_name, course: c.courses?.name, grade: c.grade, overall_pct: c.overall_pct, completion_date: c.completion_date, status: c.status, approved_at: c.approved_at }));
      break;
    }
    case "placements": {
      const { data } = await supabase.from("placements").select("company, job_role, status, applied_on, outcome, updated_at, students(student_code, full_name)").order("updated_at");
      rows = (data ?? []).map((p) => ({ student_id: p.students?.student_code, name: p.students?.full_name, company: p.company, role: p.job_role, status: p.status, applied_on: p.applied_on, outcome: p.outcome, updated_at: p.updated_at }));
      break;
    }
    case "points": {
      let q = supabase.from("points_transactions")
        .select("created_at, points, requested_points, kind, rule_key, rule_version, source_type, source_id, reason, reversed_at, students(student_code, full_name), profiles!points_transactions_created_by_fkey(full_name)")
        .order("created_at");
      if (from) q = q.gte("created_at", from);
      if (to) q = q.lte("created_at", to);
      const { data } = await q;
      rows = (data ?? []).map((t) => ({
        date: t.created_at, student_id: t.students?.student_code, name: t.students?.full_name, points: t.points, requested_points: t.requested_points,
        type: t.kind, rule: t.rule_key, rule_version: t.rule_version, related_to: t.source_type, related_id: t.source_id, reason: t.reason,
        by: t.profiles?.full_name || "System", reversed: t.reversed_at ? "yes" : "no",
      }));
      break;
    }
    case "exam-results": {
      let q = supabase.from("exam_attempts").select("attempt_no, status, auto_submitted, started_at, submitted_at, mcq_score, descriptive_score, total_score, max_score, evaluated_at, students(student_code, full_name), exams!inner(title, pass_pct, batch_id, batches(code))").neq("status", "in_progress").order("submitted_at").limit(20000);
      if (batch) q = q.eq("exams.batch_id", batch);
      if (from) q = q.gte("submitted_at", from);
      if (to) q = q.lte("submitted_at", to);
      const { data } = await q;
      rows = (data ?? []).map((a) => {
        const pct = a.max_score ? (Number(a.total_score ?? 0) / Number(a.max_score)) * 100 : null;
        return { batch: a.exams.batches?.code, exam: a.exams.title, student_id: a.students?.student_code, name: a.students?.full_name, attempt: a.attempt_no, status: a.status, auto_submitted: a.auto_submitted ? "yes" : "no",
          submitted_at: a.submitted_at, mcq_score: a.mcq_score, written_score: a.descriptive_score, total: a.total_score, max: a.max_score, percent: pct == null ? null : Math.round(pct * 10) / 10,
          result: a.status === "evaluated" && pct != null ? (pct >= Number(a.exams.pass_pct) ? "pass" : "not passed") : "pending marking" };
      });
      break;
    }
    case "support-tickets": {
      let q = supabase.from("support_tickets").select("ticket_no, category, priority, status, requester_role, assigned_name, created_at, resolved_at, closed_at, last_activity_at").order("created_at").limit(20000);
      if (from) q = q.gte("created_at", from);
      if (to) q = q.lte("created_at", to);
      const { data } = await q;
      rows = (data ?? []).map((t) => ({ ticket: t.ticket_no, category: t.category, priority: t.priority, status: t.status, raised_by: t.requester_role === "trainer" ? "mentor" : t.requester_role,
        assigned_to: t.assigned_name, created_at: t.created_at, resolved_at: t.resolved_at, closed_at: t.closed_at,
        hours_to_resolve: t.resolved_at ? Math.round((Date.parse(t.resolved_at) - Date.parse(t.created_at)) / 36e5 * 10) / 10 : null, last_activity_at: t.last_activity_at }));
      break;
    }
    case "library-usage": {
      const { data } = await supabase.from("library_items").select("title, category, source, status, version, download_count, uploaded_by_name, published_at, updated_at, courses(code), batches(code)").order("download_count", { ascending: false }).limit(20000);
      rows = (data ?? []).map((i) => ({ title: i.title, category: i.category, type: i.source, course: i.courses?.code ?? "all", batch: i.batches?.code ?? "all", status: i.status, version: i.version, opens: i.download_count, added_by: i.uploaded_by_name, published_at: i.published_at, updated_at: i.updated_at }));
      break;
    }
    case "assets": {
      const { data } = await supabase.from("assets").select("asset_tag, name, category, brand_model, serial_number, location, condition, status, purchase_date, purchase_price, warranty_until, supplier, invoice_ref, asset_assignments(holder_name, location, assigned_at, due_back, returned_at, batches(code))").order("asset_tag").limit(20000);
      rows = (data ?? []).map((a) => {
        const open = a.asset_assignments.find((x) => !x.returned_at);
        return { tag: a.asset_tag, name: a.name, category: a.category, brand_model: a.brand_model, serial: a.serial_number, location: a.location, condition: a.condition, status: a.status,
          with: open ? open.holder_name ?? open.batches?.code ?? open.location : null, due_back: open?.due_back ?? null,
          purchase_date: a.purchase_date ?? "not recorded", purchase_price: a.purchase_price ?? "not recorded", warranty_until: a.warranty_until ?? "not recorded", supplier: a.supplier ?? "not recorded", invoice: a.invoice_ref };
      });
      break;
    }
    case "staff-leave": {
      let q = supabase.from("staff_leave").select("kind, start_date, end_date, status, reason, review_note, reviewed_at, created_at, trainers(trainer_code, full_name)").order("start_date").limit(20000);
      if (f.fromDay) q = q.gte("end_date", f.fromDay);
      if (f.toDay) q = q.lte("start_date", f.toDay);
      const { data } = await q;
      rows = (data ?? []).map((l) => ({ mentor_id: l.trainers?.trainer_code, mentor: l.trainers?.full_name, type: l.kind, from: l.start_date, to: l.end_date, days: (Date.parse(l.end_date) - Date.parse(l.start_date)) / 864e5 + 1, status: l.status, reason: l.reason, decision_note: l.review_note, decided_at: l.reviewed_at, requested_at: l.created_at }));
      break;
    }
    case "student-report": {
      const today = todayInAcademy();
      const [{ data }, set] = await Promise.all([supabase.rpc("admin_student_report", { p_day: today }), settings(supabase).catch(() => null)]);
      const rules = { today, minAttendance: Number(set?.min_attendance_pct ?? 75), lowPoints: Number(set?.low_points_threshold ?? 10) };
      rows = ((data ?? []) as unknown as ReportRow[]).map((r) => {
        const rs = reasons(r, rules);
        return {
          student_id: r.student_code, name: r.full_name, phone: r.phone, parent: r.guardian_name, parent_phone: r.guardian_phone, batch: r.batch_codes,
          today: TODAY_LABEL[r.today_status], on_leave_until: r.leave_until, next_leave: r.next_leave_from ? `${r.next_leave_from} to ${r.next_leave_to}` : null,
          leave_pending: r.pending_leave_from ? `${r.pending_leave_from} to ${r.pending_leave_to}` : null, attendance_30_days: r.rate_30 == null ? null : `${r.rate_30}%`,
          absent_30_days: r.absent_30, missed_in_a_row: r.absent_streak, last_present: r.last_present, leave_days_this_month: r.leave_days_month,
          fee_overdue: r.fee_overdue, points: r.points, assignments_not_submitted: r.missed_assignments,
          needs_attention: rs.map((x) => x.label).join("; ") || null, next_step: nextStep(r, rs), follow_up_on: r.followup_on, follow_up_note: r.followup_note,
        };
      });
      break;
    }
    default:
      return null;
  }
  return rows;
}
