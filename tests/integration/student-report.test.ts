/**
 * Student report, follow-ups, admin change alerts and signed-out hardening. LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const AARAV = "50000000-0000-0000-0000-000000000001";
const DIYA = "50000000-0000-0000-0000-000000000002";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

describe.skipIf(!run)("Student report", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, student: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [admin, trainer, student] = await Promise.all([signIn("admin@example.com"), signIn("trainer@example.com"), signIn("student@example.com")]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
  });

  it("only admins can run the report", async () => {
    expect((await student.rpc("admin_student_report", {})).error).not.toBeNull();
    expect((await trainer.rpc("admin_student_report", {})).error).not.toBeNull();
    const { data, error } = await admin.rpc("admin_student_report", { p_day: today() });
    expect(error).toBeNull();
    expect((data ?? []).length).toBeGreaterThan(0);
    for (const r of data!) expect(["present", "late", "absent", "leave", "not_marked", "upcoming", "no_class"]).toContain(r.today_status);
  });

  it("shows approved leave (with the end date) and pending leave", async () => {
    const t = today();
    const { data: on } = await service.from("leave_requests").insert({ student_id: DIYA, start_date: t, end_date: addDays(t, 2), reason: "Family function out of town" }).select("id").single();
    await admin.from("leave_requests").update({ status: "approved" }).eq("id", on!.id);
    const { data: pend } = await service.from("leave_requests").insert({ student_id: AARAV, start_date: addDays(t, 3), end_date: addDays(t, 4), reason: "Doctor appointment" }).select("id").single();
    const { data } = await admin.rpc("admin_student_report", { p_day: t });
    const diya = data!.find((r: { student_id: string }) => r.student_id === DIYA)!;
    expect(diya.leave_until).toBe(addDays(t, 2));
    expect(diya.today_status).toBe("leave");
    expect(diya.leave_days_month).toBeGreaterThan(0);
    const aarav = data!.find((r: { student_id: string }) => r.student_id === AARAV)!;
    expect(aarav.pending_leave_id).toBe(pend!.id);
    expect(aarav.pending_leave_reason).toBe("Doctor appointment");
  });

  it("follow-up notes are admin-only and the writer cannot be faked", async () => {
    expect((await student.from("student_followups").insert({ student_id: AARAV, note: "fake note" })).error).not.toBeNull();
    expect((await trainer.from("student_followups").insert({ student_id: AARAV, note: "fake note" })).error).not.toBeNull();
    const trainerId = (await trainer.auth.getUser()).data.user!.id;
    const adminId = (await admin.auth.getUser()).data.user!.id;
    const { data: f, error } = await admin.from("student_followups").insert({ student_id: AARAV, note: "Called parent, back Monday", follow_up_on: today(), created_by: trainerId }).select("id, created_by, status").single();
    expect(error).toBeNull();
    expect(f).toMatchObject({ created_by: adminId, status: "open" });
    expect((await student.from("student_followups").select("id")).data).toHaveLength(0);
    const { data } = await admin.rpc("admin_student_report", { p_day: today() });
    expect(data!.find((r: { student_id: string }) => r.student_id === AARAV)).toMatchObject({ followup_id: f!.id, followup_note: "Called parent, back Monday" });
    const { data: done } = await admin.from("student_followups").update({ status: "done" }).eq("id", f!.id).select("done_by, done_at").single();
    expect(done!.done_by).toBe(adminId);
    expect(done!.done_at).not.toBeNull();
  });

  it("making someone admin alerts the admins (not the one who did it)", async () => {
    await service.from("notifications").delete().eq("title", "Admin access changed");
    const trainerId = (await trainer.auth.getUser()).data.user!.id;
    try {
      expect((await admin.from("profiles").update({ role: "admin" }).eq("id", trainerId)).error).toBeNull();
      const adminId = (await admin.auth.getUser()).data.user!.id;
      const { data: n } = await service.from("notifications").select("recipient_id, body").eq("title", "Admin access changed");
      expect(n?.[0]?.body).toMatch(/Ananya Mehta was made an admin by Academy Admin/);
      expect(n!.map((x) => x.recipient_id)).toContain(trainerId);
      expect(n!.map((x) => x.recipient_id)).not.toContain(adminId);
      expect((await admin.from("security_events").select("id").eq("event_type", "admin_change").eq("profile_id", trainerId)).data?.length).toBeGreaterThan(0);
    } finally {
      await admin.from("profiles").update({ role: "trainer" }).eq("id", trainerId);
    }
  });

  it("an admin signing in from a new device alerts the admins, a known device does not", async () => {
    const adminId = (await admin.auth.getUser()).data.user!.id;
    await service.from("notifications").delete().eq("title", "Admin signed in on a new device");
    await service.rpc("log_security_event", { p_event: "login_success", p_profile: adminId, p_details: { role: "admin", device: "known-device" } });
    await service.rpc("log_security_event", { p_event: "login_success", p_profile: adminId, p_details: { role: "admin", device: "known-device" } });
    expect((await admin.from("notifications").select("id").eq("title", "Admin signed in on a new device")).data).toHaveLength(0);
    await service.rpc("log_security_event", { p_event: "login_success", p_profile: adminId, p_details: { role: "admin", device: "brand-new-device" } });
    expect((await admin.from("notifications").select("id").eq("title", "Admin signed in on a new device")).data).toHaveLength(1);
  });

  it("signed-out visitors cannot call portal functions or read tables; public pages still work", async () => {
    const anon = createClient(URL, ANON, { auth: { persistSession: false } });
    for (const fn of ["admin_student_report", "is_admin", "trainer_available", "student_in_batch", "points_start", "event_seat_counts"]) {
      const { error } = await anon.rpc(fn, {});
      expect(error, fn).not.toBeNull();
    }
    expect((await anon.from("points_rules").select("*")).error).not.toBeNull();
    expect((await anon.from("certificate_events").select("*")).error).not.toBeNull();
    // the public certificate check and public portfolio stay open (an unknown token just finds nothing)
    expect((await anon.rpc("verify_certificate", { p_token: "00000000-0000-0000-0000-000000000000" })).error).toBeNull();
    expect((await anon.rpc("public_portfolio", { p_slug: "nobody-here" })).error).toBeNull();
  });

  it("admin sign-in rules default to two-step required and 30 idle minutes", async () => {
    const { data } = await admin.from("academy_settings").select("require_admin_mfa, admin_idle_minutes").eq("id", 1).single();
    expect(data).toEqual({ require_admin_mfa: true, admin_idle_minutes: 30 });
    expect((await admin.from("academy_settings").update({ admin_idle_minutes: 9999 }).eq("id", 1)).error).not.toBeNull();
  });
});
