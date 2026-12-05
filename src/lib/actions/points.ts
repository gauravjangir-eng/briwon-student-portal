"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";
import { clearSettingsCache } from "@/lib/queries";

type Prev = ActionResult | null;
const reason = z.string("Give a reason").trim().min(5, "Give a reason (5+ characters)").max(500);

/** Trainer (own students) or admin: behaviour / contribution bonus. `key` makes a repeated submit count once. */
export async function awardBonus(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ student_id: z.guid(), points: z.coerce.number().int("Whole points only").min(1, "At least 1"), reason, key: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("points_award_behaviour", { p_student: v.student_id, p_points: v.points, p_reason: v.reason, p_key: v.key });
  if (error) return dbError(error);
  return ok(`Awarded ${v.points} point(s).`);
}

/** Trainer or admin: ask for a deduction; an admin approves it. */
export async function requestDeduction(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ student_id: z.guid(), points: z.coerce.number().int("Whole points only").min(1, "At least 1").max(20, "At most 20"), reason }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("points_request_deduction", { p_student: v.student_id, p_points: -v.points, p_reason: v.reason });
  if (error) return dbError(error);
  return ok("Deduction requested. An admin will review it.");
}

export async function reviewDeduction(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), approve: z.enum(["true", "false"]), note: z.string().max(500).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("points_review_request", { p_request: parsed.data.id, p_approve: parsed.data.approve === "true", p_note: parsed.data.note ?? "" });
  if (error) return dbError(error);
  return ok(parsed.data.approve === "true" ? "Deduction applied." : "Deduction request rejected.");
}

/** Admin: correct a mistake (+ or -), always with a reason. */
export async function adjustPoints(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({
    student_id: z.guid(), points: z.coerce.number().int("Whole points only").min(-100).max(100).refine((n) => n !== 0, "Cannot be 0"), reason, key: z.guid(),
  }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("points_adjust", { p_student: v.student_id, p_points: v.points, p_reason: v.reason, p_key: v.key });
  if (error) return dbError(error);
  return ok("Adjustment recorded.");
}

export async function reverseTransaction(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), student_id: z.guid().optional(), reason }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("points_admin_reverse", { p_tx: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return dbError(error);
  return ok("Transaction reversed.");
}

/** Admin: rule values and on/off switches. Each changed rule gets a new version. */
export async function saveRules(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data: rules } = await supabase.from("points_rules").select("key, points, enabled");
  // Check every value first so a bad one doesn't leave the rules half saved
  const errors: Record<string, string[]> = {};
  const updates: { key: string; points: number; enabled: boolean }[] = [];
  for (const r of rules ?? []) {
    const raw = formData.get(`points:${r.key}`);
    if (raw === null) continue;
    const points = Number(raw);
    const limit = r.key === "behaviour_bonus" ? [1, 20] : [-100, 100];
    if (!Number.isInteger(points) || points < limit[0]! || points > limit[1]!) { errors[`points:${r.key}`] = [`Whole number from ${limit[0]} to ${limit[1]}`]; continue; }
    const enabled = formData.get(`enabled:${r.key}`) === "on";
    if (points !== r.points || enabled !== r.enabled) updates.push({ key: r.key, points, enabled });
  }
  if (Object.keys(errors).length) return fail("Please fix the highlighted values. Nothing was saved.", errors);
  for (const u of updates) {
    const { error } = await supabase.from("points_rules").update({ points: u.points, enabled: u.enabled }).eq("key", u.key);
    if (error) return dbError(error);
  }
  const changed = updates.length;
  const allowNegative = formData.get("allow_negative") === "on";
  const { error } = await supabase.from("academy_settings").update({ points_allow_negative: allowNegative }).eq("id", 1);
  if (error) return dbError(error);
  clearSettingsCache();
  return ok(changed ? `${changed} rule(s) updated. Past transactions keep the values they were given.` : "Saved.");
}

/** Admin: notify every active student of their points balance (also runs automatically every Monday). */
export async function sendPointsReminders(_: Prev, formData: FormData): Promise<ActionResult> {
  void formData;
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("points_send_reminders");
  if (error) return dbError(error);
  const n = data ?? 0;
  return ok(n ? `Reminder sent to ${n} student${n === 1 ? "" : "s"}.` : "No active students with a portal account to remind.");
}
