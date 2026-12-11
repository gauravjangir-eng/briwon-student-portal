/**
 * Lessons, lesson progress and fee installments: RLS and business rules.
 * Same rules as database.test.ts: LOCAL disposable Supabase only.
 *   SUPABASE_TEST_DISPOSABLE_DB=1 SUPABASE_TEST_ANON_KEY=… SUPABASE_TEST_SERVICE_KEY=… npm run test:integration
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const S1 = "50000000-0000-0000-0000-000000000001"; // Aarav, FSWD batch (trainer), enrollment completed
const S4 = "50000000-0000-0000-0000-000000000004"; // Meera, UI/UX batch (trainer2)
const FSWD = "b0000000-0000-0000-0000-000000000001";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("LMS lessons and fee installments", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, student4: SupabaseClient, service: SupabaseClient;
  let moduleId: string, lessonId: string, feeId: string;
  const created: string[] = [];

  beforeAll(async () => {
    [admin, trainer, trainer2, student, student2, student4] = await Promise.all([
      signIn("admin@example.com"), signIn("trainer@example.com"), signIn("trainer2@example.com"), signIn("student@example.com"), signIn("student2@example.com"), signIn("student4@example.com"),
    ]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    const { data: batch } = await service.from("batches").select("course_id").eq("id", FSWD).single();
    const { data: mod } = await service.from("modules").select("id").eq("course_id", batch!.course_id).order("position").limit(1).single();
    moduleId = mod!.id;
    const { data: fee } = await service.from("fees").select("id").eq("student_id", S1).limit(1).single();
    feeId = fee!.id;
  });

  afterAll(async () => {
    if (!run) return;
    await service.from("lessons").delete().in("id", created);
    await service.from("fee_installments").delete().eq("fee_id", feeId);
  });

  it("only an admin can create a lesson, and it starts as a draft", async () => {
    const t = await trainer.from("lessons").insert({ module_id: moduleId, title: "TEST trainer lesson", position: 90 }).select("id");
    expect(t.error ?? (t.data?.length === 0 ? "blocked" : null)).not.toBeNull();
    const s = await student.from("lessons").insert({ module_id: moduleId, title: "TEST student lesson", position: 91 }).select("id");
    expect(s.error).not.toBeNull();
    const a = await admin.from("lessons").insert({ module_id: moduleId, title: "TEST lesson one", position: 92 }).select("id, status, published_at").single();
    expect(a.error).toBeNull();
    expect(a.data!.status).toBe("draft");
    expect(a.data!.published_at).toBeNull();
    lessonId = a.data!.id;
    created.push(lessonId);
  });

  it("students never see a draft; the course's trainer does, another trainer does not", async () => {
    expect((await student.from("lessons").select("id").eq("id", lessonId)).data).toEqual([]);
    expect((await trainer.from("lessons").select("id").eq("id", lessonId)).data).toHaveLength(1);
    expect((await trainer2.from("lessons").select("id").eq("id", lessonId)).data).toEqual([]);
  });

  it("a student cannot tick a draft lesson", async () => {
    const r = await student.from("lesson_progress").insert({ student_id: S1, lesson_id: lessonId });
    expect(r.error).not.toBeNull();
  });

  it("publishing shows the lesson to enrolled students only and notifies active ones", async () => {
    const before = new Date().toISOString();
    const p = await admin.from("lessons").update({ status: "published" }).eq("id", lessonId).select("published_at").single();
    expect(p.data!.published_at).not.toBeNull();
    expect((await student.from("lessons").select("id").eq("id", lessonId)).data).toHaveLength(1);
    expect((await student4.from("lessons").select("id").eq("id", lessonId)).data).toEqual([]);
    // Aarav's enrollment is completed (he still sees lessons); Diya is active in the same batch and is notified.
    const n = await student2.from("notifications").select("type, link").eq("type", "course_material").gte("created_at", before);
    expect(n.data?.some((x) => x.link === `/student/course/lessons/${lessonId}`)).toBe(true);
    const n4 = await student4.from("notifications").select("id").eq("type", "course_material").gte("created_at", before);
    expect(n4.data).toEqual([]);
  });

  it("a student ticks only their own lesson, with the server time", async () => {
    const fake = "2020-01-01T00:00:00Z";
    const r = await student.from("lesson_progress").insert({ student_id: S1, lesson_id: lessonId, completed_at: fake }).select("completed_at").single();
    expect(r.error).toBeNull();
    expect(new Date(r.data!.completed_at).getFullYear()).toBeGreaterThan(2025);
    const dup = await student.from("lesson_progress").insert({ student_id: S1, lesson_id: lessonId });
    expect(dup.error?.code).toBe("23505");
    const other = await student.from("lesson_progress").insert({ student_id: S4, lesson_id: lessonId });
    expect(other.error).not.toBeNull();
    const other4 = await student4.from("lesson_progress").insert({ student_id: S4, lesson_id: lessonId });
    expect(other4.error).not.toBeNull(); // not enrolled in that course
  });

  it("progress is visible to the student, their trainer and admin only; no edits", async () => {
    expect((await student.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toHaveLength(1);
    expect((await trainer.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toHaveLength(1);
    expect((await trainer2.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toEqual([]);
    expect((await student4.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toEqual([]);
    expect((await admin.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toHaveLength(1);
    const upd = await student.from("lesson_progress").update({ completed_at: "2020-01-01T00:00:00Z" }).eq("lesson_id", lessonId).select();
    expect(upd.data ?? []).toEqual([]);
  });

  it("a student can untick their lesson", async () => {
    await student.from("lesson_progress").delete().eq("lesson_id", lessonId);
    expect((await admin.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId)).data).toEqual([]);
  });

  // ---------- Fee installments ----------
  it("only an admin can plan installments, and never above the payable fee", async () => {
    const { data: fee } = await service.from("fees").select("total_amount, waived_amount").eq("id", feeId).single();
    const payable = Number(fee!.total_amount) - Number(fee!.waived_amount);
    const s = await student.from("fee_installments").insert({ fee_id: feeId, position: 1, amount: 100, due_date: "2027-01-01" });
    expect(s.error).not.toBeNull();
    const t = await trainer.from("fee_installments").insert({ fee_id: feeId, position: 1, amount: 100, due_date: "2027-01-01" });
    expect(t.error).not.toBeNull();
    const half = Math.floor(payable / 2);
    const a1 = await admin.from("fee_installments").insert({ fee_id: feeId, position: 1, amount: half, due_date: "2027-01-01" });
    expect(a1.error).toBeNull();
    const tooMuch = await admin.from("fee_installments").insert({ fee_id: feeId, position: 2, amount: payable - half + 1, due_date: "2027-02-01" });
    expect(tooMuch.error?.code).toBe("23514");
    const a2 = await admin.from("fee_installments").insert({ fee_id: feeId, position: 2, amount: payable - half, due_date: "2027-02-01" });
    expect(a2.error).toBeNull();
    const dupPos = await admin.from("fee_installments").insert({ fee_id: feeId, position: 2, amount: 1, due_date: "2027-03-01" });
    expect(dupPos.error).not.toBeNull();
  });

  it("the student sees their own plan; others see nothing", async () => {
    expect((await student.from("fee_installments").select("id").eq("fee_id", feeId)).data).toHaveLength(2);
    expect((await student4.from("fee_installments").select("id").eq("fee_id", feeId)).data).toEqual([]);
    expect((await trainer.from("fee_installments").select("id").eq("fee_id", feeId)).data).toEqual([]);
  });

  it("installment changes are written to the audit log", async () => {
    const { data } = await service.from("audit_logs").select("action").eq("entity", "fee_installments").limit(5);
    expect(data?.length).toBeGreaterThan(0);
  });

  // ---------- Certificate decline ----------
  it("only an admin can decline a certificate, with a reason; the student sees it and is notified", async () => {
    const E2 = "e0000000-0000-0000-0000-000000000002"; // Diya
    const before = new Date(Date.now() - 1000).toISOString();
    expect((await trainer.rpc("reject_certificate", { p_enrollment: E2, p_reason: "Not allowed for trainers" })).error).not.toBeNull();
    expect((await student2.rpc("reject_certificate", { p_enrollment: E2, p_reason: "Self rejection test" })).error).not.toBeNull();
    expect((await admin.rpc("reject_certificate", { p_enrollment: E2, p_reason: "no" })).error?.message).toMatch(/reason/i);
    expect((await admin.rpc("reject_certificate", { p_enrollment: E2, p_reason: "Capstone presentation pending" })).error).toBeNull();
    const mine = await student2.from("certificate_decisions").select("reason").eq("enrollment_id", E2);
    expect(mine.data?.[0]?.reason).toBe("Capstone presentation pending");
    expect((await student4.from("certificate_decisions").select("id").eq("enrollment_id", E2)).data).toEqual([]);
    expect((await student2.from("certificate_decisions").insert({ enrollment_id: E2, student_id: "50000000-0000-0000-0000-000000000002", decision: "rejected", reason: "forged row" })).error).not.toBeNull();
    const n = await student2.from("notifications").select("id").eq("type", "certificate_rejected").gte("created_at", before);
    expect(n.data?.length).toBe(1);
  });

  it("an issued certificate cannot be declined", async () => {
    const { data: issued } = await service.from("certificates").select("enrollment_id").eq("status", "approved").limit(1);
    if (!issued?.length) return; // nothing issued in this database yet
    const r = await admin.rpc("reject_certificate", { p_enrollment: issued[0]!.enrollment_id, p_reason: "Should not be possible" });
    expect(r.error?.message).toMatch(/already issued/i);
  });
});
