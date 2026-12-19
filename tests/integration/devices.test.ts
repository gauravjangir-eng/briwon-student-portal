/**
 * One-device sign-in and usernames, against a LOCAL Supabase stack (never production).
 * Run:  npx supabase start && npx supabase db reset && SUPABASE_TEST_DISPOSABLE_DB=1 npm run test:integration
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const PHONE = "a".repeat(64);
const LAPTOP = "b".repeat(64);

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("usernames and one-device sign-in", () => {
  let admin: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  let studentId: string;

  beforeAll(async () => {
    [admin, student, student2] = await Promise.all([signIn("admin@example.com"), signIn("student3@example.com"), signIn("student4@example.com")]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    studentId = (await student.auth.getUser()).data.user!.id;
    await admin.rpc("reset_account_device", { p_profile: studentId });
  });

  it("gives every account a unique username, and only admins can change it", async () => {
    const { data } = await student.from("profiles").select("username").eq("id", studentId).single();
    expect(data!.username).toMatch(/^[a-z0-9][a-z0-9._]{2,31}$/);
    const { error } = await student.from("profiles").update({ username: "hacker" }).eq("id", studentId);
    expect(error?.code).toBe("42501");
  });

  it("generates a different username for a second person with the same name", async () => {
    const email = `same-name-${Date.now()}@example.com`;
    const { data: a } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: "Kabir Singh" } });
    const { data: p } = await service.from("profiles").select("username").eq("id", a.user!.id).single();
    expect(p!.username).toMatch(/^kabir\.singh\d+$/);
    await service.auth.admin.deleteUser(a.user!.id);
  });

  it("a login created with a password (Generate login ID) links to the student record", async () => {
    const email = `generated.${Date.now()}@example.com`;
    const { data: rec } = await admin.from("students").insert({ full_name: "TEST Generated Login", email, phone: "+91 90000 00002" }).select("id").single();
    const { data: u, error } = await service.auth.admin.createUser({ email, password: "Abcd2345xy", email_confirm: true, user_metadata: { full_name: "TEST Generated Login" } });
    expect(error).toBeNull();
    try {
      const { data: linked } = await admin.from("students").select("profile_id").eq("id", rec!.id).single();
      expect(linked!.profile_id).toBe(u.user!.id);
      const { data: p } = await service.from("profiles").update({ must_change_password: true }).eq("id", u.user!.id).select("role, username, must_change_password").single();
      expect(p).toMatchObject({ role: "student", username: "test.login", must_change_password: true });
      // Only the server clears the flag, after the person chose their own password (setPassword):
      // a direct API call from the person cannot skip the step.
      const c = createClient(URL, ANON, { auth: { persistSession: false } });
      await c.auth.signInWithPassword({ email, password: "Abcd2345xy" });
      expect((await c.from("profiles").update({ must_change_password: false }).eq("id", u.user!.id)).error?.code).toBe("42501");
      expect((await service.from("profiles").update({ must_change_password: false }).eq("id", u.user!.id)).error).toBeNull();
    } finally {
      await service.from("students").delete().eq("id", rec!.id);
      await service.auth.admin.deleteUser(u.user!.id);
    }
  });

  it("binds the first device, then blocks and queues a second one", async () => {
    expect((await student.rpc("claim_device", { p_device: PHONE, p_label: "Android phone · Chrome" })).data).toBe("bound");
    expect((await student.rpc("claim_device", { p_device: PHONE, p_label: "Android phone · Chrome" })).data).toBe("ok");
    expect((await student.rpc("claim_device", { p_device: LAPTOP, p_label: "Windows PC · Edge" })).data).toBe("blocked");
    // Page checks never create requests; only a sign-in does.
    const { count: none } = await admin.from("device_requests").select("id", { count: "exact", head: true }).eq("profile_id", studentId).eq("status", "pending");
    expect(none).toBe(0);
    expect((await student.rpc("claim_device", { p_device: LAPTOP, p_label: "Windows PC · Edge", p_request: true })).data).toBe("blocked");
    expect((await student.rpc("claim_device", { p_device: LAPTOP, p_label: "Windows PC · Edge", p_request: true })).data).toBe("blocked");
    const { data: reqs } = await admin.from("device_requests").select("id, label").eq("profile_id", studentId).eq("status", "pending");
    expect(reqs).toHaveLength(1);
    // Admins were notified
    const { count: notes } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("type", "device_request");
    expect(notes).toBeGreaterThan(0);
  });

  it("does not let a student approve their own request, write devices, or read someone else's", async () => {
    const { data: reqs } = await student.from("device_requests").select("id").eq("status", "pending");
    expect(reqs!.length).toBe(1);
    expect((await student.rpc("decide_device_request", { p_request: reqs![0].id, p_approve: true })).error?.code).toBe("42501");
    expect((await student.rpc("reset_account_device", { p_profile: studentId })).error?.code).toBe("42501");
    const { error: ins } = await student.from("account_devices").update({ device_hash: LAPTOP }).eq("profile_id", studentId).select();
    const { data: still } = await admin.from("account_devices").select("device_hash").eq("profile_id", studentId).single();
    expect(ins === null || ins.code === "42501").toBe(true);
    expect(still!.device_hash).toBe(PHONE);
    const { data: others } = await student2.from("account_devices").select("profile_id").eq("profile_id", studentId);
    expect(others).toHaveLength(0);
  });

  it("admin approval moves the account to the new device and blocks the old one", async () => {
    const { data: reqs } = await admin.from("device_requests").select("id").eq("profile_id", studentId).eq("status", "pending");
    expect((await admin.rpc("decide_device_request", { p_request: reqs![0].id, p_approve: true })).error).toBeNull();
    expect((await student.rpc("claim_device", { p_device: LAPTOP })).data).toBe("ok");
    expect((await student.rpc("claim_device", { p_device: PHONE })).data).toBe("blocked");
    // Already handled
    expect((await admin.rpc("decide_device_request", { p_request: reqs![0].id, p_approve: false })).error?.message).toMatch(/already handled/);
  });

  it("reset lets the next device bind; admins and the Settings switch are exempt", async () => {
    await admin.rpc("reset_account_device", { p_profile: studentId });
    expect((await student.rpc("claim_device", { p_device: PHONE })).data).toBe("bound");
    expect((await admin.rpc("claim_device", { p_device: LAPTOP })).data).toBe("exempt");
    await admin.from("academy_settings").update({ single_device_login: false }).eq("id", 1);
    expect((await student.rpc("claim_device", { p_device: LAPTOP })).data).toBe("exempt");
    await admin.from("academy_settings").update({ single_device_login: true }).eq("id", 1);
    await admin.rpc("reset_account_device", { p_profile: studentId });
  });

  it("anonymous visitors cannot call the device functions", async () => {
    const anon = createClient(URL, ANON, { auth: { persistSession: false } });
    expect((await anon.rpc("claim_device", { p_device: PHONE })).error).not.toBeNull();
    expect((await anon.from("account_devices").select("profile_id")).data ?? []).toHaveLength(0);
  });
});
