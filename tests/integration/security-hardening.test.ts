/**
 * Least-privilege checks (migration 20261219000100), against a LOCAL Supabase stack (never production).
 * Run:  npx supabase start && npx supabase db reset && SUPABASE_TEST_DISPOSABLE_DB=1 npm run test:integration
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const S1 = "50000000-0000-0000-0000-000000000001";
const FSWD = "b0000000-0000-0000-0000-000000000001";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("least privilege for the public key", () => {
  let anon: SupabaseClient, student: SupabaseClient, admin: SupabaseClient, service: SupabaseClient;
  let studentProfile: string;

  beforeAll(async () => {
    anon = createClient(URL, ANON, { auth: { persistSession: false } });
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    [student, admin] = await Promise.all([signIn("student5@example.com"), signIn("admin@example.com")]);
    studentProfile = (await student.auth.getUser()).data.user!.id;
  });

  it("gives anonymous callers no table access at all, even on newer tables", async () => {
    for (const table of ["students", "exams", "support_tickets", "security_events", "points_transactions", "staff_profiles"]) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error?.code, table).toBe("42501");
    }
  });

  it("lets anonymous callers use only the public certificate and portfolio checks", async () => {
    const { error: cert } = await anon.rpc("verify_certificate", { p_token: "00000000-0000-0000-0000-000000000000" });
    expect(cert).toBeNull();
    const { error: portfolio } = await anon.rpc("public_portfolio", { p_slug: "nobody-here" });
    expect(portfolio).toBeNull();
    for (const [fn, args] of [
      ["student_in_batch", { p_student: S1, p_batch: FSWD }],
      ["is_holiday", { p_batch: FSWD, p_day: "2026-12-25" }],
      ["points_adjust", { p_student: S1, p_points: 50, p_reason: "test", p_key: null }],
      ["is_admin", {}],
    ] as const) {
      const { error } = await anon.rpc(fn, args);
      expect(error?.code, fn).toBe("42501");
    }
  });

  it("keeps the functions signed-in users need", async () => {
    const { data, error } = await student.rpc("my_student_id");
    expect(error).toBeNull();
    expect(data).toBeTruthy();
    const { error: adminErr } = await admin.rpc("is_admin");
    expect(adminErr).toBeNull();
  });

  it("does not let a student skip choosing their own password after an admin set one", async () => {
    await service.from("profiles").update({ must_change_password: true }).eq("id", studentProfile);
    const { error } = await student.from("profiles").update({ must_change_password: false }).eq("id", studentProfile);
    expect(error?.code).toBe("42501");
    const { data } = await service.from("profiles").select("must_change_password").eq("id", studentProfile).single();
    expect(data!.must_change_password).toBe(true);
    // The server (service role) clears it once the password really changed.
    const { error: serverErr } = await service.from("profiles").update({ must_change_password: false }).eq("id", studentProfile);
    expect(serverErr).toBeNull();
  });

  it("still lets a student edit their own name and phone", async () => {
    const { error } = await student.from("profiles").update({ phone: "9876543210" }).eq("id", studentProfile);
    expect(error).toBeNull();
  });
});
