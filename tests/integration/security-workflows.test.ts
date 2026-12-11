/**
 * M. Security monitoring and J. Workflow automation. LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const FSWD = "b0000000-0000-0000-0000-000000000001";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}
const uid = async (c: SupabaseClient) => (await c.auth.getUser()).data.user!.id;

describe.skipIf(!run)("M · security monitoring", () => {
  let admin: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [admin, student, student2] = await Promise.all([signIn("admin@example.com"), signIn("student@example.com"), signIn("student2@example.com")]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("security_events").delete().gte("id", 0);
    await service.from("notifications").delete().eq("type", "security");
  });

  it("only the server writes security events; nobody can insert directly", async () => {
    const me = await uid(student);
    expect((await student.rpc("log_security_event", { p_event: "login_success", p_profile: me })).error).not.toBeNull();
    expect((await admin.rpc("log_security_event", { p_event: "login_success", p_profile: me })).error).not.toBeNull();
    expect((await student.from("security_events").insert({ event_type: "login_success", profile_id: me })).error).not.toBeNull();
    expect((await service.rpc("log_security_event", { p_event: "login_success", p_profile: me, p_ip_hash: "iphash1" })).error).toBeNull();
    expect((await student.from("security_events").select("event_type").eq("profile_id", me)).data).toHaveLength(1);
    expect((await student2.from("security_events").select("id").eq("profile_id", me)).data).toHaveLength(0);
    expect((await admin.from("security_events").select("id").eq("profile_id", me)).data).toHaveLength(1);
  });

  it("five failed sign-ins in 15 minutes raise one suspicious alert to admins", async () => {
    const victim = await uid(student2);
    for (let i = 0; i < 7; i++) await service.rpc("log_security_event", { p_event: "login_failed", p_profile: victim, p_ip_hash: `ip-${i}` });
    const { data: sus } = await admin.from("security_events").select("severity, details").eq("event_type", "suspicious_activity").eq("profile_id", victim);
    expect(sus).toHaveLength(1);
    expect(sus![0]!.severity).toBe("critical");
    const { data: n } = await admin.from("notifications").select("title").eq("type", "security").eq("title", "Suspicious sign-in activity");
    expect(n).toHaveLength(1);
    // the student does not see suspicious-activity rows, even about themselves
    expect((await student2.from("security_events").select("event_type").eq("event_type", "suspicious_activity")).data).toHaveLength(0);
  });

  it("app errors are scrubbed and admin-only", async () => {
    expect((await service.rpc("log_app_error", { p_source: "test", p_message: "failed for rahul@example.com with token=abc123 eyJa.eyJb.c", p_path: "/x?secret=1" })).error).toBeNull();
    const { data } = await admin.from("app_error_logs").select("message, path").eq("source", "test").order("id", { ascending: false }).limit(1).single();
    expect(data!.message).not.toMatch(/rahul@|abc123|eyJa/);
    expect(data!.path).toBe("/x");
    expect((await student.from("app_error_logs").select("id")).data).toHaveLength(0);
    expect((await student.rpc("log_app_error", { p_source: "x", p_message: "y" })).error).not.toBeNull();
  });

  it("job health and session tools are admin-only; admins cannot end their own sessions here", async () => {
    expect((await student.rpc("job_health")).error).not.toBeNull();
    const { data: jobs, error } = await admin.rpc("job_health");
    expect(error).toBeNull();
    expect((jobs ?? []).map((j: { jobname: string }) => j.jobname)).toEqual(expect.arrayContaining(["briwon-workflows"]));
    const target = await uid(student2);
    expect((await student.rpc("admin_user_sessions", { p_profile: target })).error).not.toBeNull();
    expect(((await admin.rpc("admin_user_sessions", { p_profile: target })).data ?? []).length).toBeGreaterThan(0);
    expect((await admin.rpc("admin_end_user_sessions", { p_profile: await uid(admin) })).error?.message).toMatch(/own Account page/);
    const { data: ended } = await admin.rpc("admin_end_user_sessions", { p_profile: target });
    expect(ended).toBeGreaterThan(0);
    expect(((await admin.rpc("admin_user_sessions", { p_profile: target })).data ?? []).length).toBe(0);
    // refresh no longer works for the signed-out person
    expect((await student2.auth.refreshSession()).error).not.toBeNull();
  });
});

describe.skipIf(!run)("J · workflow automation", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  let assignmentId: string;
  beforeAll(async () => {
    [admin, trainer, student2] = await Promise.all([signIn("admin@example.com"), signIn("trainer@example.com"), signIn("student2@example.com")]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("assignments").delete().like("title", "TEST WF %");
    await service.from("workflow_deliveries").delete().neq("rule_key", "");
    const a = await service.from("assignments").insert({ batch_id: FSWD, course_id: (await service.from("batches").select("course_id").eq("id", FSWD).single()).data!.course_id, title: "TEST WF essay", deadline: new Date(Date.now() + 6 * 3600_000).toISOString(), max_marks: 10, status: "published" }).select("id").single();
    if (a.error) throw a.error;
    assignmentId = a.data!.id;
  });

  it("only admins see and change workflows; key and channel are fixed", async () => {
    expect((await trainer.from("workflow_rules").select("key")).data).toHaveLength(0);
    expect((await trainer.from("workflow_rules").update({ enabled: true }).eq("key", "assignment_deadline").select("key")).data ?? []).toHaveLength(0);
    expect((await admin.from("workflow_rules").select("key")).data).toHaveLength(8);
    expect((await admin.from("workflow_rules").update({ channel: "email" }).eq("key", "fee_due")).error).not.toBeNull();
    expect((await admin.from("workflow_rules").update({ consecutive_failures: 99 }).eq("key", "fee_due")).error?.message).toMatch(/Only the switch/);
    expect((await trainer.rpc("run_workflow_now", { p_key: "assignment_deadline" })).error).not.toBeNull();
  });

  it("sends a deadline reminder once, never twice, and logs each run", async () => {
    const before = (await student2.from("notifications").select("id").like("title", "Due soon: TEST WF essay")).data!.length;
    const r1 = await admin.rpc("run_workflow_now", { p_key: "assignment_deadline" });
    expect(r1.error).toBeNull();
    expect(r1.data.status).toBe("success");
    const r2 = await admin.rpc("run_workflow_now", { p_key: "assignment_deadline" });
    expect(r2.data.status).toBe("success");
    const after = (await student2.from("notifications").select("id").like("title", "Due soon: TEST WF essay")).data!.length;
    expect(after - before).toBe(1);
    const { data: runs } = await admin.from("workflow_runs").select("status, trigger").eq("rule_key", "assignment_deadline").order("id", { ascending: false }).limit(2);
    expect(runs).toEqual([{ status: "success", trigger: "manual" }, { status: "success", trigger: "manual" }]);
  });

  it("disabled workflows do not run on schedule; enabled ones run when due", async () => {
    await service.from("workflow_rules").update({ enabled: false }).neq("key", "");
    await service.from("workflow_rules").update({ last_run_at: null }).neq("key", "");
    expect((await service.rpc("run_due_workflows")).data).toBe(0);
    await admin.from("workflow_rules").update({ enabled: true }).eq("key", "pending_reviews");
    expect((await service.rpc("run_due_workflows")).data).toBe(1);
    expect((await service.rpc("run_due_workflows")).data).toBe(0); // not due again until its interval passes
  });

  it("a failing workflow is logged, retried with back-off, then admins are alerted", async () => {
    await service.from("notifications").delete().like("title", "Workflow failing:%");
    // break the workflow on purpose: an invalid parameter makes make_interval() fail
    await service.from("workflow_rules").update({ enabled: true, params: { days_waiting: "x" }, last_run_at: null, last_status: null, consecutive_failures: 0, max_retries: 1 }).eq("key", "pending_reviews");
    await service.rpc("run_due_workflows");
    let { data: w } = await service.from("workflow_rules").select("last_status, consecutive_failures").eq("key", "pending_reviews").single();
    expect(w).toMatchObject({ last_status: "failed", consecutive_failures: 1 });
    // retry becomes due after 15 minutes: move the clock back
    await service.from("workflow_rules").update({ last_run_at: new Date(Date.now() - 16 * 60_000).toISOString() }).eq("key", "pending_reviews");
    await service.rpc("run_due_workflows");
    ({ data: w } = await service.from("workflow_rules").select("last_status, consecutive_failures").eq("key", "pending_reviews").single());
    expect(w).toMatchObject({ consecutive_failures: 2 });
    const { data: runs } = await admin.from("workflow_runs").select("status, trigger, error").eq("rule_key", "pending_reviews").order("id", { ascending: false }).limit(2);
    expect(runs!.map((r) => r.trigger)).toEqual(["retry", "schedule"]);
    expect(runs![0]!.error).toBeTruthy();
    expect((await admin.from("notifications").select("id").like("title", "Workflow failing:%")).data!.length).toBeGreaterThan(0);
    await service.from("workflow_rules").update({ enabled: false, params: { days_waiting: 2 }, consecutive_failures: 0, last_status: null, max_retries: 3 }).eq("key", "pending_reviews");
    await service.from("workflow_rules").update({ enabled: true }).eq("key", "attendance_reminder");
    await service.from("assignments").delete().eq("id", assignmentId);
  });
});
