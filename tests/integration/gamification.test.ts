/**
 * N. Gamification (badges + opt-in leaderboard). LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const FSWD = "b0000000-0000-0000-0000-000000000001";
const UIUX = "b0000000-0000-0000-0000-000000000002";
const DIYA = "50000000-0000-0000-0000-000000000002";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("N · gamification", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student2: SupabaseClient, student4: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [admin, trainer, trainer2, student2, student4] = await Promise.all(["admin", "trainer", "trainer2", "student2", "student4"].map((u) => signIn(`${u}@example.com`)));
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("student_badges").delete().neq("badge_key", "");
    await service.from("badges").update({ enabled: false }).neq("key", "");
    await service.from("gamification_prefs").delete().neq("student_id", "00000000-0000-0000-0000-000000000000");
  });

  it("badges start switched off; nothing is awarded until an admin enables them", async () => {
    expect((await admin.from("badges").select("key").eq("enabled", true)).data).toHaveLength(0);
    expect(await (await admin.rpc("run_badge_awards")).data).toBe(0);
    expect((await student2.from("badges").select("key")).data).toHaveLength(0);
  });

  it("students cannot award themselves, enable badges or run awards", async () => {
    expect((await student2.from("student_badges").insert({ student_id: DIYA, badge_key: "first_100_points" })).error).not.toBeNull();
    expect((await student2.rpc("run_badge_awards")).error).not.toBeNull();
    expect((await student2.from("badges").update({ enabled: true }).eq("key", "first_100_points").select("key")).data ?? []).toHaveLength(0);
    expect((await student2.from("points_transactions").insert({ student_id: DIYA, points: 500, kind: "manual", reason: "me" })).error).not.toBeNull();
    expect((await trainer.rpc("run_badge_awards")).error).not.toBeNull();
  });

  it("awards from verified records only, once, with evidence; admins can revoke with a reason (audited) and it is not re-awarded", async () => {
    // threshold 1 present class: use the student's real attendance records
    const present = (await service.from("attendance").select("id", { count: "exact", head: true }).eq("student_id", DIYA).in("status", ["present", "late"])).count ?? 0;
    expect((await admin.from("badges").update({ enabled: true, threshold: Math.max(1, present) , key: "hacked", criteria: "certificate" }).eq("key", "regular_20").select("key, criteria").single()).data).toEqual({ key: "regular_20", criteria: "attendance_present" });
    const n = (await admin.rpc("run_badge_awards")).data;
    const { data: award } = await admin.from("student_badges").select("id, evidence").eq("student_id", DIYA).eq("badge_key", "regular_20").maybeSingle();
    if (present > 0) {
      expect(n).toBeGreaterThan(0);
      expect(award!.evidence).toMatchObject({ criteria: "attendance_present", value: present });
      expect((await admin.rpc("run_badge_awards")).data).toBe(0); // once only
      expect((await admin.rpc("revoke_badge", { p_award: award!.id, p_reason: "x" })).error?.message).toMatch(/reason/);
      expect((await admin.rpc("revoke_badge", { p_award: award!.id, p_reason: "Attendance was corrected" })).error).toBeNull();
      expect((await admin.rpc("run_badge_awards")).data).toBe(0); // revoked: not re-awarded
      const { data: logs } = await admin.from("audit_logs").select("action").eq("entity", "student_badges").eq("entity_id", award!.id).eq("action", "badge_revoke");
      expect(logs).toHaveLength(1);
      expect((await trainer.rpc("revoke_badge", { p_award: award!.id, p_reason: "Not allowed", p_restore: true })).error).not.toBeNull();
    } else {
      expect(award).toBeNull();
    }
    // a badge whose threshold is not reached is never awarded
    await admin.from("badges").update({ enabled: true, threshold: 100000 }).eq("key", "first_100_points");
    await admin.rpc("run_badge_awards");
    expect((await admin.from("student_badges").select("id").eq("badge_key", "first_100_points")).data).toHaveLength(0);
    const { data: prog } = await student2.rpc("my_badge_progress");
    expect(prog.find((p: { badge_key: string }) => p.badge_key === "first_100_points")).toMatchObject({ threshold: 100000 });
  });

  it("leaderboard is opt-in, shows first name + initial only, and only to the batch", async () => {
    expect((await student2.rpc("batch_leaderboard", { p_batch: FSWD })).data).toHaveLength(0);
    expect((await student2.from("gamification_prefs").upsert({ student_id: DIYA, show_on_leaderboard: true })).error).toBeNull();
    const { data } = await student2.rpc("batch_leaderboard", { p_batch: FSWD });
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ rank: 1, is_me: true });
    expect(data[0].display_name).toMatch(/^\S+( \S\.)?$/);
    expect((await trainer.rpc("batch_leaderboard", { p_batch: FSWD })).data).toHaveLength(1);
    expect((await student4.rpc("batch_leaderboard", { p_batch: FSWD })).error).not.toBeNull();
    expect((await trainer2.rpc("batch_leaderboard", { p_batch: FSWD })).error).not.toBeNull();
    expect((await student4.from("gamification_prefs").upsert({ student_id: DIYA, show_on_leaderboard: false })).error).not.toBeNull();
    expect((await student4.rpc("batch_leaderboard", { p_batch: UIUX })).error).toBeNull();
  });
});
