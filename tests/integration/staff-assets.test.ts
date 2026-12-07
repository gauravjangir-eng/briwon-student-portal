/**
 * G. Staff management and H. Inventory. LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const T1 = "70000000-0000-0000-0000-000000000001";
const T2 = "70000000-0000-0000-0000-000000000002";
const FSWD = "b0000000-0000-0000-0000-000000000001";
const STUDENT2_PROFILE = "a0000000-0000-0000-0000-000000000022";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}
const day = (offset: number) => new Date(Date.now() + 5.5 * 3600_000 + offset * 86400_000).toISOString().slice(0, 10);

describe.skipIf(!run)("G · staff management", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [admin, trainer, trainer2, student2] = await Promise.all(["admin", "trainer", "trainer2", "student2"].map((u) => signIn(`${u}@example.com`)));
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("staff_leave").delete().in("trainer_id", [T1, T2]);
    await service.from("staff_profiles").delete().in("trainer_id", [T1, T2]);
    await service.from("class_sessions").delete().like("title", "TEST LEAVE %");
  });

  it("HR details are admin-only; a mentor edits only bio, skills and qualifications; students see nothing", async () => {
    expect((await admin.from("staff_profiles").insert({ trainer_id: T1, employment_type: "full_time", max_weekly_hours: 30, admin_notes: "ok" })).error).toBeNull();
    const own = await trainer.from("staff_profiles").update({ bio: "React mentor", skills: ["React", " React ", "SQL"], max_weekly_hours: 80, admin_notes: "hacked" }).eq("trainer_id", T1).select("bio, skills, max_weekly_hours, admin_notes").single();
    expect(own.data).toMatchObject({ bio: "React mentor", max_weekly_hours: 30, admin_notes: "ok" });
    expect(own.data!.skills.sort()).toEqual(["React", "SQL"]);
    expect((await trainer2.from("staff_profiles").select("trainer_id").eq("trainer_id", T1)).data).toHaveLength(0);
    expect((await trainer2.from("staff_profiles").insert({ trainer_id: T1, bio: "x" })).error).not.toBeNull();
    expect((await student2.from("staff_profiles").select("trainer_id")).data).toHaveLength(0);
    expect((await student2.from("staff_leave").select("id")).data).toHaveLength(0);
  });

  it("a mentor requests leave for themself only; cannot approve it; overlaps refused", async () => {
    expect((await trainer.from("staff_leave").insert({ trainer_id: T2, kind: "casual", start_date: day(10), end_date: day(10), reason: "Family" })).error).not.toBeNull();
    const r = await trainer.from("staff_leave").insert({ trainer_id: T1, kind: "casual", start_date: day(10), end_date: day(11), reason: "Family function", status: "approved" }).select("id, status").single();
    expect(r.error).toBeNull();
    expect(r.data!.status).toBe("pending");
    expect((await trainer.from("staff_leave").update({ status: "approved" }).eq("id", r.data!.id)).error?.message).toMatch(/only cancel/);
    expect((await trainer.from("staff_leave").insert({ trainer_id: T1, kind: "sick", start_date: day(11), end_date: day(12), reason: "Overlap" })).error?.message).toMatch(/already have leave/);
    expect((await trainer2.from("staff_leave").select("id").eq("id", r.data!.id)).data).toHaveLength(0);
  });

  it("admin approves; approved leave blocks new classes for that mentor and lists existing ones", async () => {
    const { data: leave } = await admin.from("staff_leave").select("id").eq("trainer_id", T1).eq("status", "pending").single();
    // an existing class on a leave day (created before approval)
    const starts = new Date(`${day(10)}T10:00:00+05:30`).toISOString();
    const ends = new Date(`${day(10)}T11:00:00+05:30`).toISOString();
    const s1 = await admin.from("class_sessions").insert({ batch_id: FSWD, trainer_id: T1, title: "TEST LEAVE existing", starts_at: starts, ends_at: ends, location: "Online" }).select("id").single();
    expect(s1.error).toBeNull();
    expect((await admin.from("staff_leave").update({ status: "rejected" }).eq("id", leave!.id)).error?.message).toMatch(/reason/);
    expect((await admin.from("staff_leave").update({ status: "approved", review_note: "Enjoy" }).eq("id", leave!.id)).error).toBeNull();
    const { data: affected } = await admin.rpc("sessions_during_leave", { p_leave: leave!.id });
    expect(affected.map((a: { title: string }) => a.title)).toContain("TEST LEAVE existing");
    const s2 = await admin.from("class_sessions").insert({ batch_id: FSWD, trainer_id: T1, title: "TEST LEAVE new", starts_at: new Date(`${day(11)}T15:00:00+05:30`).toISOString(), ends_at: new Date(`${day(11)}T16:00:00+05:30`).toISOString(), location: "Online" });
    expect(s2.error?.message).toMatch(/approved leave/);
    // the mentor is notified
    expect((await trainer.from("notifications").select("id").eq("title", "Leave approved")).data!.length).toBeGreaterThan(0);
  });

  it("workload numbers are admin-only", async () => {
    const { data, error } = await admin.rpc("staff_workload");
    expect(error).toBeNull();
    const t1 = data.find((r: { trainer_id: string }) => r.trainer_id === T1);
    expect(t1.batches).toBeGreaterThan(0);
    expect(t1.max_weekly_hours).toBe(30);
    expect(t1.leave_days_upcoming).toBe(2);
    expect((await trainer.rpc("staff_workload")).error).not.toBeNull();
  });
});

describe.skipIf(!run)("H · inventory", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, student2: SupabaseClient, service: SupabaseClient;
  let assetId: string;
  beforeAll(async () => {
    [admin, trainer, student2] = await Promise.all(["admin", "trainer", "student2"].map((u) => signIn(`${u}@example.com`)));
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("assets").delete().like("name", "TEST ASSET %");
  });

  it("only admins add assets; the tag is server-generated; price and warranty stay empty unless entered", async () => {
    expect((await trainer.from("assets").insert({ name: "TEST ASSET x", category: "laptop" })).error).not.toBeNull();
    const r = await admin.from("assets").insert({ name: "TEST ASSET Dell laptop", category: "laptop", serial_number: "SN-TEST-1", asset_tag: "FAKE-1", status: "assigned" }).select("id, asset_tag, status, purchase_price, warranty_until").single();
    expect(r.error).toBeNull();
    expect(r.data!.asset_tag).toMatch(/^AST-\d{4}-\d{4}$/);
    expect(r.data).toMatchObject({ status: "available", purchase_price: null, warranty_until: null });
    assetId = r.data!.id;
    expect((await admin.from("assets").insert({ name: "TEST ASSET dup", category: "laptop", serial_number: "sn-test-1" })).error).not.toBeNull();
    expect((await admin.from("assets").update({ purchase_date: "2026-05-01", warranty_until: "2026-01-01" }).eq("id", assetId)).error).not.toBeNull();
  });

  it("assign → holder sees it (no price) → return; one holder at a time; status follows records", async () => {
    expect((await admin.from("assets").update({ status: "assigned" }).eq("id", assetId)).error?.message).toMatch(/Assign/);
    expect((await admin.rpc("assign_asset", { p_asset: assetId, p_profile: STUDENT2_PROFILE, p_batch: null, p_location: null, p_due: null, p_notes: "Course laptop" })).error).toBeNull();
    expect((await admin.rpc("assign_asset", { p_asset: assetId, p_profile: STUDENT2_PROFILE, p_batch: null, p_location: null, p_due: null, p_notes: "" })).error?.message).toMatch(/assigned/);
    const mine = await student2.rpc("my_assets");
    expect(mine.data[0]).toMatchObject({ name: "TEST ASSET Dell laptop", serial_number: "SN-TEST-1" });
    expect(JSON.stringify(mine.data)).not.toMatch(/price|supplier/);
    expect((await student2.from("assets").select("id")).data).toHaveLength(0);
    expect((await trainer.from("asset_assignments").select("id").eq("asset_id", assetId)).data).toHaveLength(0);
    expect((await student2.rpc("return_asset", { p_asset: assetId, p_condition: "good", p_notes: "" })).error).not.toBeNull();
    expect((await admin.rpc("return_asset", { p_asset: assetId, p_condition: "fair", p_notes: "Scratch on lid" })).error).toBeNull();
    const { data: a } = await admin.from("assets").select("status, condition").eq("id", assetId).single();
    expect(a).toEqual({ status: "available", condition: "fair" });
  });

  it("repairs move the asset to maintenance and back, with cost only when entered", async () => {
    const m = await admin.rpc("asset_maintenance_open", { p_asset: assetId, p_issue: "Battery drains fast", p_vendor: "" });
    expect(m.error).toBeNull();
    expect((await admin.rpc("assign_asset", { p_asset: assetId, p_profile: STUDENT2_PROFILE, p_batch: null, p_location: null, p_due: null, p_notes: "" })).error?.message).toMatch(/maintenance/);
    expect((await admin.rpc("asset_maintenance_close", { p_id: m.data, p_resolution: "", p_cost: null, p_condition: "good" })).error).not.toBeNull();
    expect((await admin.rpc("asset_maintenance_close", { p_id: m.data, p_resolution: "Battery replaced", p_cost: null, p_condition: "good" })).error).toBeNull();
    const { data: rep } = await admin.from("asset_maintenance").select("status, cost").eq("id", m.data).single();
    expect(rep).toEqual({ status: "resolved", cost: null });
    const { data: logs } = await admin.from("audit_logs").select("id").eq("entity", "assets").eq("entity_id", assetId);
    expect(logs!.length).toBeGreaterThan(2);
  });
});
