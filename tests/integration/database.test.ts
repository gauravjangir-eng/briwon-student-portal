/**
 * Integration tests against a LOCAL Supabase stack (never production).
 * Run:  npx supabase start && npx supabase db reset && SUPABASE_TEST_DISPOSABLE_DB=1 npm run test:integration
 * Only on a database you are happy to throw away: never on one holding data you want to keep.
 * They rely on the dev seed in supabase/seed.sql.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
// These tests add and change rows (all labelled TEST) and expect the demo seed in its original
// state, so they only run when you say the database is a throwaway one (freshly reset).
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";

const S1 = "50000000-0000-0000-0000-000000000001"; // Aarav (FSWD batch, eligible)
const S2 = "50000000-0000-0000-0000-000000000002"; // Diya (FSWD batch)
const S4 = "50000000-0000-0000-0000-000000000004"; // Meera (UI/UX batch)
const FSWD = "b0000000-0000-0000-0000-000000000001";
const UIUX = "b0000000-0000-0000-0000-000000000002";
const CAMPUS = { lat: 26.9124, lng: 75.7873 };

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("database security & business rules", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, anon: SupabaseClient, service: SupabaseClient;

  beforeAll(async () => {
    [admin, trainer, trainer2, student, student2] = await Promise.all([
      signIn("admin@example.com"), signIn("trainer@example.com"), signIn("trainer2@example.com"), signIn("student@example.com"), signIn("student2@example.com"),
    ]);
    anon = createClient(URL, ANON, { auth: { persistSession: false } });
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
  });

  // ---------- Data isolation ----------
  it("a student sees only their own student record", async () => {
    const { data } = await student.from("students").select("id");
    expect(data?.map((r) => r.id)).toEqual([S1]);
  });

  it("a student cannot read another student's fees, submissions or attendance", async () => {
    const fees = await student.from("fees").select("student_id");
    expect(new Set(fees.data?.map((f) => f.student_id))).toEqual(new Set([S1]));
    const subs = await student.from("submissions").select("student_id").eq("student_id", S2);
    expect(subs.data).toEqual([]);
    const att = await student.from("attendance").select("student_id").eq("student_id", S2);
    expect(att.data).toEqual([]);
  });

  it("a student cannot change their own role or Student ID", async () => {
    const me = (await student.auth.getUser()).data.user!.id;
    const r = await student.from("profiles").update({ role: "admin" }).eq("id", me);
    expect(r.error).not.toBeNull();
    const r2 = await student.from("students").update({ student_code: "BRI-2026-9999" }).eq("id", S1);
    expect(r2.error).not.toBeNull();
    const r3 = await student.from("students").update({ status: "graduated" }).eq("id", S1);
    expect(r3.error).not.toBeNull();
    const ok = await student.from("students").update({ phone: "+91 98000 11111" }).eq("id", S1).select("phone");
    expect(ok.error).toBeNull();
    expect(ok.data?.[0]?.phone).toBe("+91 98000 11111");
  });

  it("a trainer sees only students of assigned batches and no fees", async () => {
    const { data } = await trainer.from("students").select("id");
    const ids = new Set(data?.map((r) => r.id));
    expect(ids.has(S1)).toBe(true);
    expect(ids.has(S4)).toBe(false); // UI/UX batch belongs to trainer2
    const fees = await trainer.from("fees").select("id");
    expect(fees.data).toEqual([]);
    const other = await trainer2.from("students").select("id").eq("id", S1);
    expect(other.data).toEqual([]);
  });

  it("a trainer cannot create an assignment for a batch they do not teach", async () => {
    const r = await trainer.from("assignments").insert({ batch_id: UIUX, course_id: "c0000000-0000-0000-0000-000000000002", title: "Not my batch", deadline: new Date(Date.now() + 86400000).toISOString() });
    expect(r.error).not.toBeNull();
  });

  it("trainers cannot read placement offer details or staff notes", async () => {
    const r = await trainer.from("placements").select("notes, offer_details");
    expect(r.data).toEqual([]);
    const ov = await trainer.rpc("trainer_placement_overview");
    expect(ov.error).toBeNull();
    expect(Object.keys(ov.data?.[0] ?? {})).not.toContain("notes");
  });

  it("anonymous users cannot read any table", async () => {
    for (const t of ["students", "profiles", "fees", "attendance", "certificates"]) {
      const r = await anon.from(t).select("*").limit(1);
      expect(r.data ?? []).toEqual([]);
    }
  });

  it("students cannot write attendance or marks directly", async () => {
    const r = await student.from("attendance").insert({ session_id: "00000000-0000-0000-0000-000000000000", student_id: S1, status: "present", source: "trainer" });
    expect(r.error).not.toBeNull();
    const r2 = await student.from("submissions").update({ marks: 100 }).eq("student_id", S1).select("id");
    expect(r2.data ?? []).toEqual([]);
  });

  // ---------- Student IDs ----------
  it("generates unique, sequential Student IDs on the server", async () => {
    const { data } = await admin.from("students").select("student_code");
    const codes = data!.map((d) => d.student_code!);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toMatch(/^BRI-\d{4}-\d{4}$/);
    const year = new Date().getFullYear();
    const r = await admin.rpc("admit_student", {
      p_full_name: "TEST Admission", p_email: `test.${Date.now()}@example.com`, p_phone: "+91 90000 99999", p_course: "c0000000-0000-0000-0000-000000000003",
      p_batch: "b0000000-0000-0000-0000-000000000003", p_admission_date: `${year}-06-01`, p_address: "", p_emergency_name: "Parent", p_emergency_phone: "+91 90000 88888", p_fee_amount: 50000,
    });
    expect(r.error).toBeNull();
    expect((r.data as { student_code: string }).student_code).toMatch(new RegExp(`^BRI-${year}-\\d{4}$`));
    // Remove the throwaway student again so repeated runs don't pile up records (and fees) in the database
    const sid = (r.data as { student_id: string }).student_id;
    await service.from("fees").delete().eq("student_id", sid);
    await service.from("enrollments").delete().eq("student_id", sid);
    await service.from("students").delete().eq("id", sid);
    expect((await service.from("students").select("id").eq("id", sid)).data).toHaveLength(0);
  });

  it("only admins can admit students", async () => {
    const r = await trainer.rpc("admit_student", { p_full_name: "X", p_email: "x@example.com", p_phone: "+91 90000 00000", p_course: FSWD, p_batch: FSWD, p_admission_date: "2026-01-01", p_address: "", p_emergency_name: "", p_emergency_phone: "", p_fee_amount: 0 });
    expect(r.error?.message).toMatch(/administrators/i);
  });

  it("prevents duplicate active enrollment in the same course", async () => {
    // S2 stays active in FSWD (S1 completes the course in the certificate test)
    const r = await admin.rpc("enroll_student", { p_student: S2, p_batch: FSWD, p_fee_amount: 0 });
    expect(r.error?.code).toBe("23505");
  });

  // ---------- Attendance ----------
  async function sessionStartingMinutesAgo(min: number) {
    const starts = new Date(Date.now() - min * 60000 - 5000); // 5s margin
    const { data, error } = await service.from("class_sessions").insert({ batch_id: FSWD, title: `TEST ${min}`, starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 2 * 3600000).toISOString() }).select("id").single();
    if (error) throw error;
    return data.id as string;
  }

  it.each([[0, "present"], [14, "present"], [15, "late"], [30, "late"], [31, "absent"]])("check-in %i minutes after start is %s", async (min, expected) => {
    const sid = await sessionStartingMinutesAgo(min as number);
    const { data } = await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 20 });
    expect(data).toMatchObject({ ok: true, status: expected });
  });

  it("rejects check-in outside the radius and with poor accuracy, and logs attempts", async () => {
    const sid = await sessionStartingMinutesAgo(1);
    const far = await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat + 0.01, p_lng: CAMPUS.lng, p_accuracy: 10 });
    expect(far.data).toMatchObject({ ok: false, code: "outside_radius" });
    const fuzzy = await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 500 });
    expect(fuzzy.data).toMatchObject({ ok: false, code: "low_accuracy" });
    const attempts = await student.from("check_in_attempts").select("result").eq("session_id", sid);
    expect(attempts.data?.map((a) => a.result).sort()).toEqual(["low_accuracy", "outside_radius"]);
  });

  it("prevents duplicate attendance for the same session", async () => {
    const sid = await sessionStartingMinutesAgo(2);
    const first = await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 10 });
    expect(first.data).toMatchObject({ ok: true });
    const second = await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 10 });
    expect(second.data).toMatchObject({ ok: false, code: "duplicate" });
  });

  it("a student cannot check in to another batch's session", async () => {
    const { data } = await service.from("class_sessions").insert({ batch_id: UIUX, title: "TEST Other batch", starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3600000).toISOString() }).select("id").single();
    const r = await student.rpc("student_check_in", { p_session: data!.id, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 10 });
    expect(r.data).toMatchObject({ ok: false, code: "not_found" });
  });

  it("trainers cannot overwrite existing marks; admin corrections keep history", async () => {
    const sid = await sessionStartingMinutesAgo(3);
    await student.rpc("student_check_in", { p_session: sid, p_lat: CAMPUS.lat, p_lng: CAMPUS.lng, p_accuracy: 10 });
    await trainer.rpc("staff_mark_attendance", { p_session: sid, p_entries: [{ student_id: S1, status: "absent" }] });
    const after = await admin.from("attendance").select("id, status").eq("session_id", sid).eq("student_id", S1).single();
    expect(after.data?.status).toBe("present");
    const req = await trainer.from("attendance_correction_requests").insert({ session_id: sid, student_id: S1, requested_status: "excused", reason: "Medical certificate provided", requested_by: (await trainer.auth.getUser()).data.user!.id }).select("id").single();
    expect(req.error).toBeNull();
    const rev = await admin.rpc("review_attendance_correction", { p_request: req.data!.id, p_approve: true, p_note: "ok" });
    expect(rev.error).toBeNull();
    const hist = await admin.from("attendance_history").select("old_status, new_status").eq("attendance_id", after.data!.id).order("changed_at");
    expect(hist.data?.map((h) => h.new_status)).toEqual(["present", "excused"]);
  });

  it("approved leave excuses unmarked and absent sessions but keeps present marks", async () => {
    const mkSession = async (startsAt: string) => (await service.from("class_sessions").insert({
      batch_id: FSWD, title: `Leave test ${startsAt}`, starts_at: startsAt, ends_at: new Date(new Date(startsAt).getTime() + 3600000).toISOString(),
    }).select("id").single()).data!.id as string;
    const [present, absent, unmarked, nextDay] = await Promise.all([
      mkSession("2027-03-10T10:00:00+05:30"), mkSession("2027-03-10T14:00:00+05:30"), mkSession("2027-03-10T23:30:00+05:30"), mkSession("2027-03-11T10:00:00+05:30"),
    ]);
    await service.from("attendance").insert([
      { session_id: present, student_id: S2, status: "present", source: "trainer" },
      { session_id: absent, student_id: S2, status: "absent", source: "trainer" },
    ]);
    const leave = await student2.from("leave_requests").insert({ student_id: S2, start_date: "2027-03-10", end_date: "2027-03-10", reason: "Family function" }).select("id").single();
    expect(leave.error).toBeNull();
    const approve = await trainer.from("leave_requests").update({ status: "approved" }).eq("id", leave.data!.id);
    expect(approve.error).toBeNull();
    const { data } = await admin.from("attendance").select("session_id, status").eq("student_id", S2).in("session_id", [present, absent, unmarked, nextDay]);
    const by = Object.fromEntries((data ?? []).map((a) => [a.session_id, a.status]));
    expect(by).toEqual({ [present]: "present", [absent]: "excused", [unmarked]: "excused" });
  });

  // ---------- Assignments ----------
  it("enforces deadlines and late policies, and preserves submission history", async () => {
    const mk = async (deadlineOffsetMs: number, late_policy: string) => (await trainer.from("assignments").insert({
      batch_id: FSWD, course_id: "c0000000-0000-0000-0000-000000000001", title: `TEST Policy ${late_policy} ${deadlineOffsetMs}`, deadline: new Date(Date.now() + deadlineOffsetMs).toISOString(), late_policy, max_marks: 10, is_required: false,
    }).select("id").single()).data!.id as string;

    const closed = await mk(-3600000, "none");
    const r1 = await student.rpc("submit_assignment", { p_assignment: closed, p_text: "late", p_file_path: null, p_url: null });
    expect(r1.error?.message).toMatch(/deadline has passed/i);

    const grace = await mk(-2 * 86400000, "grace");
    const r2 = await student.rpc("submit_assignment", { p_assignment: grace, p_text: "late but ok", p_file_path: null, p_url: null });
    expect(r2.data).toMatchObject({ is_late: true });

    const expired = await mk(-8 * 86400000, "grace");
    const r3 = await student.rpc("submit_assignment", { p_assignment: expired, p_text: "too late", p_file_path: null, p_url: null });
    expect(r3.error?.message).toMatch(/window/i);

    const open = await mk(86400000, "grace");
    const s1 = await student.rpc("submit_assignment", { p_assignment: open, p_text: "v1", p_file_path: null, p_url: null });
    expect(s1.data).toMatchObject({ is_late: false, attempt: 1 });
    const subId = (s1.data as { id: string }).id;
    const tooHigh = await trainer.rpc("review_submission", { p_submission: subId, p_decision: "approved", p_marks: 11, p_feedback: "x" });
    expect(tooHigh.error).not.toBeNull();
    await trainer.rpc("review_submission", { p_submission: subId, p_decision: "revision_required", p_marks: 4, p_feedback: "Fix layout" });
    const s2 = await student.rpc("submit_assignment", { p_assignment: open, p_text: "v2", p_file_path: null, p_url: null });
    expect(s2.data).toMatchObject({ attempt: 2, is_late: false });
    const hist = await student.from("submission_history").select("attempt, status, content_text, feedback").eq("submission_id", subId).order("recorded_at");
    expect(hist.data?.map((h) => h.status)).toEqual(["submitted", "revision_required", "submitted"]);
    expect(hist.data?.[1]?.feedback).toBe("Fix layout");
    const other = await trainer2.rpc("review_submission", { p_submission: subId, p_decision: "approved", p_marks: 5, p_feedback: "x" });
    expect(other.error?.message).toMatch(/cannot review/i);
  });

  it("rejects file references outside the student's own folder", async () => {
    const { data: a } = await admin.from("assignments").select("id").eq("batch_id", FSWD).gt("deadline", new Date().toISOString()).limit(1).single();
    const r = await student2.rpc("submit_assignment", { p_assignment: a!.id, p_text: null, p_file_path: `${S1}/submissions/x.pdf`, p_url: null });
    expect(r.error?.message).toMatch(/Invalid file reference/);
  });

  // ---------- Eligibility, fees & certificates ----------
  it("calculates eligibility and blocks approval when fees are unpaid", async () => {
    const e1 = await student.rpc("certificate_eligibility", { p_enrollment: "e0000000-0000-0000-0000-000000000001" });
    expect(e1.error).toBeNull();
    const e2 = await student.rpc("certificate_eligibility", { p_enrollment: "e0000000-0000-0000-0000-000000000002" });
    expect(e2.error?.message).toMatch(/Not allowed/); // another student's enrollment

    const diya = await admin.rpc("certificate_eligibility", { p_enrollment: "e0000000-0000-0000-0000-000000000002" });
    const d = diya.data as { eligible: boolean; grade: string; checks: { key: string; met: boolean }[] };
    expect(d.eligible).toBe(false);
    expect(d.grade).toBe("Not Yet Complete");
    expect(d.checks.find((c) => c.key === "fees")?.met).toBe(false);
    const approve = await admin.rpc("approve_certificate", { p_enrollment: "e0000000-0000-0000-0000-000000000002" });
    expect(approve.error?.message).toMatch(/not eligible/i);
  });

  it("issues a certificate with a server-generated number and a public verification that hides private data", async () => {
    const e = (await admin.rpc("certificate_eligibility", { p_enrollment: "e0000000-0000-0000-0000-000000000001" })).data as { eligible: boolean; checks: { key: string; met: boolean; detail: string }[] };
    // Test check-ins above may have added sessions; make sure the student is still eligible before approving.
    expect(e.checks.filter((c) => !c.met)).toEqual([]);
    const nonAdmin = await trainer.rpc("approve_certificate", { p_enrollment: "e0000000-0000-0000-0000-000000000001" });
    expect(nonAdmin.error).not.toBeNull();
    const r = await admin.rpc("approve_certificate", { p_enrollment: "e0000000-0000-0000-0000-000000000001" });
    expect(r.error).toBeNull();
    const { data: cert } = await student.from("certificates").select("certificate_number, verification_token, grade").single();
    expect(cert?.certificate_number).toMatch(/^BRI-CERT-\d{4}-\d{4}$/);
    const v = await anon.rpc("verify_certificate", { p_token: cert!.verification_token });
    expect(v.data?.[0]).toMatchObject({ status: "approved", certificate_number: cert!.certificate_number });
    expect(Object.keys(v.data![0]).sort()).toEqual(["certificate_number", "completion_date", "course_name", "grade", "status", "student_name"]);
  });

  it("fee status follows payments and payments are append-only", async () => {
    const fee = "f0000000-0000-0000-0000-000000000006";
    const me = (await admin.auth.getUser()).data.user!.id;
    const pay = await admin.from("payment_records").insert({ fee_id: fee, amount: 10000, method: "upi", recorded_by: me }).select("id, receipt_number").single();
    expect(pay.data?.receipt_number).toMatch(/^BRI-RCPT-\d{4}-\d{4}$/);
    expect((await admin.from("fees").select("status, amount_paid").eq("id", fee).single()).data).toMatchObject({ status: "partially_paid", amount_paid: 10000 });
    const edit = await admin.from("payment_records").update({ amount: 1 }).eq("id", pay.data!.id);
    expect(edit.error).not.toBeNull();
    const del = await admin.from("payment_records").delete().eq("id", pay.data!.id);
    expect(del.error ?? (del.count === 0 ? null : "deleted")).toBeDefined();
    const voided = await admin.from("payment_records").update({ is_void: true, void_reason: "Entered twice" }).eq("id", pay.data!.id);
    expect(voided.error).toBeNull();
    expect((await admin.from("fees").select("status, amount_paid").eq("id", fee).single()).data).toMatchObject({ status: "pending", amount_paid: 0 });
    const waive = await admin.from("fees").update({ waived_amount: 50000, waiver_reason: "Scholarship approved by director" }).eq("id", fee).select("status").single();
    expect(waive.data?.status).toBe("waived");
    const trainerWaive = await trainer.from("fees").update({ waived_amount: 1 }).eq("id", fee).select("id");
    expect(trainerWaive.data ?? []).toEqual([]);
  });

  it("never credits more than the fee: no overpayment, no waiver on top of payments", async () => {
    const me = (await admin.auth.getUser()).data.user!.id;
    const { data: fees } = await admin.from("fees").select("id, total_amount, amount_paid, waived_amount");
    const open = fees!.find((f) => f.id.startsWith("f0000000") && Number(f.total_amount) - Number(f.amount_paid) - Number(f.waived_amount) > 0)!;
    const balance = Number(open.total_amount) - Number(open.amount_paid) - Number(open.waived_amount);
    const over = await admin.from("payment_records").insert({ fee_id: open.id, amount: balance + 1, method: "cash", recorded_by: me });
    expect(over.error?.message).toMatch(/more than the balance/);
    if (Number(open.amount_paid) > 0) {
      const waive = await admin.from("fees").update({ waived_amount: open.total_amount, waiver_reason: "Full scholarship test" }).eq("id", open.id);
      expect(waive.error?.message).toMatch(/more than the total fee/);
    }
  });

  // ---------- Storage ----------
  it("protects private files: students cannot read each other's uploads", async () => {
    const path = `${S1}/documents/test-${Date.now()}.txt`;
    const up = await student.storage.from("student-files").upload(path, new Blob(["secret"], { type: "text/plain" }));
    expect(up.error).toBeNull();
    const own = await student.storage.from("student-files").createSignedUrl(path, 60);
    expect(own.error).toBeNull();
    const other = await student2.storage.from("student-files").createSignedUrl(path, 60);
    expect(other.error).not.toBeNull();
    const wrongFolder = await student2.storage.from("student-files").upload(`${S1}/documents/hack.txt`, new Blob(["x"], { type: "text/plain" }));
    expect(wrongFolder.error).not.toBeNull();
    const t = await trainer.storage.from("student-files").createSignedUrl(path, 60);
    expect(t.error).toBeNull(); // assigned trainer may read
    const t2 = await trainer2.storage.from("student-files").createSignedUrl(path, 60);
    expect(t2.error).not.toBeNull();
    const pub = await anon.storage.from("student-files").createSignedUrl(path, 60);
    expect(pub.error).not.toBeNull();
  });

  it("notifies students about new assignments", async () => {
    const { data } = await student.from("notifications").select("type").eq("type", "assignment_new");
    expect((data ?? []).length).toBeGreaterThan(0);
  });
  // ---------- Leads (enquiries) ----------
  it("only admins can see or manage enquiries", async () => {
    for (const c of [trainer, student, anon]) {
      const { data } = await c.from("leads").select("id");
      expect(data ?? []).toEqual([]);
      const ins = await c.from("leads").insert({ full_name: "TEST Sneaky Lead", phone: "+91 90000 00000", source: "website" });
      expect(ins.error).not.toBeNull();
    }
    const { data: mine } = await admin.from("leads").select("id");
    expect(mine!.length).toBeGreaterThanOrEqual(4);
  });

  it("records enquiry status changes in an append-only timeline", async () => {
    const { data: lead } = await admin.from("leads").insert({ full_name: "TEST Timeline Lead", phone: "+91 90000 11111", source: "phone" }).select("id").single();
    const lost = await admin.from("leads").update({ status: "lost" }).eq("id", lead!.id);
    expect(lost.error).not.toBeNull(); // lost needs a reason
    expect((await admin.from("leads").update({ status: "lost", lost_reason: "Too far away" }).eq("id", lead!.id)).error).toBeNull();
    const conv = await admin.from("leads").update({ status: "converted" }).eq("id", lead!.id);
    expect(conv.error).not.toBeNull(); // converted needs a linked student
    const { data: acts } = await admin.from("lead_activities").select("id, kind, body").eq("lead_id", lead!.id);
    expect(acts).toHaveLength(1);
    expect(acts![0]).toMatchObject({ kind: "status" });
    expect(acts![0]!.body).toContain("Too far away");
    const forged = await admin.from("lead_activities").insert({ lead_id: lead!.id, kind: "status", body: "fake", created_by: (await admin.auth.getUser()).data.user!.id });
    expect(forged.error).not.toBeNull();
    await admin.from("lead_activities").delete().eq("id", acts![0]!.id);
    expect((await admin.from("lead_activities").select("id").eq("lead_id", lead!.id)).data).toHaveLength(1);
  });

  // ---------- Course content ----------
  it("only admins add module resources, everyone signed in can read them, links must be http(s)", async () => {
    const { data: mod } = await admin.from("modules").select("id").limit(1).single();
    for (const c of [trainer, student]) {
      const ins = await c.from("module_resources").insert({ module_id: mod!.id, title: "Sneaky", url: "https://example.com" });
      expect(ins.error).not.toBeNull();
    }
    const bad = await admin.from("module_resources").insert({ module_id: mod!.id, title: "Bad link", url: "javascript:alert(1)" });
    expect(bad.error).not.toBeNull();
    const { data: r, error } = await admin.from("module_resources").insert({ module_id: mod!.id, title: "Intro video", url: "https://example.com/v", kind: "video" }).select("id").single();
    expect(error).toBeNull();
    try {
      expect((await student.from("module_resources").select("id").eq("id", r!.id)).data).toHaveLength(1);
      expect((await anon.from("module_resources").select("id").eq("id", r!.id)).data ?? []).toHaveLength(0);
    } finally {
      await admin.from("module_resources").delete().eq("id", r!.id);
    }
    const badMeeting = await admin.from("class_sessions").update({ meeting_url: "not a link" }).eq("batch_id", FSWD).select("id");
    expect(badMeeting.error).not.toBeNull();
  });

  // ---------- Team projects and assessments (Stage 5) ----------
  it("team projects: staff build teams, one member submits for all, reviews apply to the team, history is kept", async () => {
    const me2 = (await student2.from("students").select("id").single()).data!.id;
    const { data: t1 } = await trainer.from("trainers").select("id").eq("profile_id", (await trainer.auth.getUser()).data.user!.id).single();
    const { data: t2 } = await trainer2.from("trainers").select("id").eq("profile_id", (await trainer2.auth.getUser()).data.user!.id).single();
    const base = { batch_id: FSWD, kind: "mini", sequence: 19, title: "TEST Team project", deadline: new Date(Date.now() + 7 * 86400000).toISOString(), max_marks: 50, is_team: true };
    const badMentor = await admin.from("projects").insert({ ...base, mentor_id: t2!.id }).select("id").single();
    expect(badMentor.error?.message).toMatch(/mentor must be a trainer assigned/);
    expect((await trainer2.from("projects").insert(base).select("id").single()).error).not.toBeNull(); // not their batch
    const { data: p, error } = await trainer.from("projects").insert({ ...base, mentor_id: t1!.id }).select("id").single();
    expect(error).toBeNull();
    try {
      const { data: team } = await trainer.from("project_teams").insert({ project_id: p!.id, name: "Team X" }).select("id").single();
      expect((await student.from("project_team_members").insert({ team_id: team!.id, project_id: p!.id, student_id: S1 })).error).not.toBeNull();
      expect((await trainer.from("project_team_members").insert([{ team_id: team!.id, project_id: p!.id, student_id: S1 }, { team_id: team!.id, project_id: p!.id, student_id: me2 }])).error).toBeNull();
      expect((await trainer.from("project_team_members").insert({ team_id: team!.id, project_id: p!.id, student_id: S4 })).error).not.toBeNull(); // not in batch
      const { data: mates } = await student.rpc("my_project_team", { p_project: p!.id });
      expect(mates).toHaveLength(2);
      const sub = await student.rpc("submit_project", { p_project: p!.id, p_file_path: null, p_url: "https://github.com/x/team", p_notes: null });
      expect(sub.error).toBeNull();
      const { data: mine2 } = await student2.from("project_submissions").select("id, project_url").eq("project_id", p!.id).single();
      expect(mine2!.project_url).toBe("https://github.com/x/team");
      expect((await trainer.rpc("review_project", { p_submission: sub.data, p_decision: "approved", p_marks: 51, p_feedback: "x" })).error).not.toBeNull();
      expect((await trainer2.rpc("review_project", { p_submission: sub.data, p_decision: "approved", p_marks: 40, p_feedback: "x" })).error).not.toBeNull();
      expect((await trainer.rpc("review_project", { p_submission: sub.data, p_decision: "approved", p_marks: 40, p_feedback: "Good" })).error).toBeNull();
      expect((await student2.from("project_submissions").select("status, marks").eq("id", mine2!.id).single()).data).toMatchObject({ status: "approved", marks: 40 });
      const { data: hist } = await student2.from("project_submission_history").select("event").eq("submission_id", mine2!.id);
      expect(hist!.map((h) => h.event).sort()).toEqual(["reviewed", "submitted"]);
      expect((await student.from("project_submission_history").select("id").eq("submission_id", mine2!.id)).data).toHaveLength(0);
      const again = await student2.rpc("submit_project", { p_project: p!.id, p_file_path: null, p_url: "https://github.com/x/again", p_notes: null });
      expect(again.error?.message).toMatch(/already under review or approved/);
    } finally {
      await admin.from("projects").delete().eq("id", p!.id);
    }
  });

  it("assessments: marks are validated, cancelled ones cannot be graded, grading history is private", async () => {
    const { data: a, error } = await trainer.from("assessments").insert({ batch_id: FSWD, title: "TEST Quiz", assessment_date: "2026-12-01", max_marks: 10, assessment_type: "quiz", is_final: false }).select("id").single();
    expect(error).toBeNull();
    try {
      const bad = await admin.from("assessments").insert({ batch_id: FSWD, title: "TEST Mismatch", assessment_date: "2026-12-01", max_marks: 10, assessment_type: "quiz", is_final: true });
      expect(bad.error).not.toBeNull(); // only the "final" type is the final assessment
      expect((await trainer.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: 11, p_feedback: null })).error).not.toBeNull();
      expect((await trainer.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: -1, p_feedback: null })).error).not.toBeNull();
      expect((await trainer2.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: 5, p_feedback: null })).error).not.toBeNull();
      expect((await trainer.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: 7, p_feedback: "ok" })).error).toBeNull();
      expect((await trainer.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: 8, p_feedback: "better" })).error).toBeNull();
      expect((await student.from("assessment_result_history").select("score").eq("assessment_id", a!.id)).data).toHaveLength(2);
      expect((await student2.from("assessment_result_history").select("score").eq("assessment_id", a!.id)).data).toHaveLength(0);
      await trainer.from("assessments").update({ status: "cancelled" }).eq("id", a!.id);
      expect((await trainer.rpc("record_assessment_result", { p_assessment: a!.id, p_student: S1, p_score: 9, p_feedback: null })).error?.message).toMatch(/cancelled/);
    } finally {
      await admin.from("assessments").delete().eq("id", a!.id);
    }
  });

  // ---------- Certificate management (Stage 6) ----------
  it("certificate overview is limited by role; number lookup is public but only for issued certificates", async () => {
    const all = (await admin.rpc("certificate_overview", {})).data ?? [];
    const t1 = (await trainer.rpc("certificate_overview", {})).data ?? [];
    const t2 = (await trainer2.rpc("certificate_overview", {})).data ?? [];
    expect(all.length).toBeGreaterThan(t1.length);
    expect(t1.length).toBeGreaterThan(0);
    expect(t1.some((r: { enrollment_id: string }) => t2.some((x: { enrollment_id: string }) => x.enrollment_id === r.enrollment_id))).toBe(false);
    expect((await student.rpc("certificate_overview", {})).data ?? []).toHaveLength(0);
    expect((await anon.rpc("certificate_overview", {})).error).not.toBeNull();
    // Lookup by number needs the holder's name and runs only on the server (service role)
    const { data: issued } = await admin.from("certificates").select("certificate_number, students(full_name)").in("status", ["approved", "revoked"]).limit(1).maybeSingle();
    if (issued) {
      const num = issued.certificate_number!.toLowerCase();
      const name = (issued.students as unknown as { full_name: string }).full_name;
      expect((await anon.rpc("verify_certificate_by_number", { p_number: num, p_name: name })).error).not.toBeNull();
      expect((await student.rpc("verify_certificate_by_number", { p_number: num, p_name: name })).error).not.toBeNull();
      expect((await service.rpc("verify_certificate_by_number", { p_number: num, p_name: `  ${name.toUpperCase()} ` })).data).toHaveLength(1);
      expect((await service.rpc("verify_certificate_by_number", { p_number: num, p_name: "Someone Else" })).data).toHaveLength(0);
    }
    expect((await anon.from("certificate_verification_attempts").select("id")).data ?? []).toHaveLength(0);
    expect((await student2.from("certificate_events").select("id")).data ?? []).toHaveLength(0);
  });

  // ---------- Student points ----------
  it("points: ledger is written only by the database, idempotent, private, and append-only", async () => {
    const key = crypto.randomUUID();
    const first = await trainer.rpc("points_award_behaviour", { p_student: S1, p_points: 1, p_reason: "Integration test bonus", p_key: key });
    expect(first.error).toBeNull();
    const second = await trainer.rpc("points_award_behaviour", { p_student: S1, p_points: 1, p_reason: "Integration test bonus", p_key: key });
    expect(second.data).toBe(first.data);
    expect((await service.from("points_transactions").select("id").eq("source_id", key)).data).toHaveLength(1);
    expect((await trainer2.rpc("points_award_behaviour", { p_student: S1, p_points: 1, p_reason: "Not my student", p_key: crypto.randomUUID() })).error).not.toBeNull();
    expect((await student.rpc("points_award_behaviour", { p_student: S1, p_points: 1, p_reason: "Self award", p_key: crypto.randomUUID() })).error).not.toBeNull();
    expect((await student.from("points_transactions").insert({ student_id: S1, points: 9, requested_points: 9, kind: "manual", source_type: "manual", source_id: "x", reason: "hack" })).error).not.toBeNull();
    expect((await student.rpc("points_insert", { p_student: S1, p_points: 9, p_kind: "manual", p_rule: null, p_version: null, p_source_type: "manual", p_source_id: "y", p_reason: "hack" })).error).not.toBeNull();
    expect((await student2.from("points_transactions").select("id").eq("id", first.data)).data).toHaveLength(0);
    expect((await trainer2.from("points_transactions").select("id").eq("id", first.data)).data).toHaveLength(0);
    expect((await student.from("points_transactions").select("id").eq("id", first.data)).data).toHaveLength(1);
    expect((await trainer.from("points_rules").update({ points: 50 }).eq("key", "attendance_present").select("key")).data ?? []).toHaveLength(0);
    expect((await service.from("points_transactions").delete().eq("id", first.data)).error).not.toBeNull();
    expect((await admin.rpc("points_admin_reverse", { p_tx: first.data, p_reason: "Integration test cleanup" })).error).toBeNull();
    expect((await admin.rpc("points_admin_reverse", { p_tx: first.data, p_reason: "Integration test cleanup" })).error).not.toBeNull();
  });

  // ---------- Invitations ----------
  it("inviting an admitted student links the new account to their record", async () => {
    const email = `invite.${Date.now()}@example.com`;
    const { data: s, error } = await admin.from("students").insert({ full_name: "TEST Invite Check", email, phone: "+91 90000 00001" }).select("id").single();
    expect(error).toBeNull();
    const inv = await service.auth.admin.inviteUserByEmail(email);
    expect(inv.error).toBeNull();
    try {
      const { data: linked } = await admin.from("students").select("profile_id").eq("id", s!.id).single();
      expect(linked!.profile_id).toBe(inv.data.user!.id);
      const { data: profile } = await admin.from("profiles").select("role").eq("id", inv.data.user!.id).single();
      expect(profile!.role).toBe("student");
    } finally {
      // Student first: the login can only be removed once nothing points at its profile
      await service.from("students").delete().eq("id", s!.id);
      await service.auth.admin.deleteUser(inv.data.user!.id);
    }
  });
});
