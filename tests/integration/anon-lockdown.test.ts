/**
 * Signed-out visitors (anon) and the Briwon AI rate limit. LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("signed-out visitors", () => {
  const anon = createClient(URL, ANON, { auth: { persistSession: false } });

  it("cannot read or write any table, old or new", async () => {
    for (const t of ["students", "profiles", "academy_settings", "assets", "staff_profiles", "academy_networks", "assistant_kb_entries", "badges", "assistant_requests"]) {
      const read = await anon.from(t).select("*").limit(1);
      expect(read.error, `read ${t}`).not.toBeNull();
    }
    expect((await anon.from("assets").insert({})).error).not.toBeNull();
  });

  it("cannot run portal functions, only the two public pages", async () => {
    for (const fn of ["is_admin", "run_points_jobs", "event_seat_counts", "is_holiday", "assistant_rate_check"]) {
      const { error } = await anon.rpc(fn as never, {} as never);
      expect(error, fn).not.toBeNull();
    }
    expect((await anon.rpc("public_portfolio", { p_slug: "nobody-here" })).error).toBeNull();
    expect((await anon.rpc("verify_certificate", { p_token: "00000000-0000-0000-0000-000000000000" })).error).toBeNull();
  });
});

describe.skipIf(!run)("Briwon AI rate limit", () => {
  let student: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [student, student2] = await Promise.all([signIn("student@example.com"), signIn("student2@example.com")]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("assistant_requests").delete().gte("id", 0);
  });

  it("allows 40 questions per 5 minutes per person, counted in the database", async () => {
    for (let i = 0; i < 40; i++) expect((await student.rpc("assistant_rate_check")).data).toBe(true);
    expect((await student.rpc("assistant_rate_check")).data).toBe(false);
    // another person is not affected
    expect((await student2.rpc("assistant_rate_check")).data).toBe(true);
  });

  it("nobody can read or clear the counter directly", async () => {
    expect((await student.from("assistant_requests").select("id")).error).not.toBeNull();
    expect((await student.from("assistant_requests").delete().gte("id", 0)).error).not.toBeNull();
  });
});
