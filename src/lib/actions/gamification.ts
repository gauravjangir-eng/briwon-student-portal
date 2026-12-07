"use server";
import { z } from "zod";
import { requireRole, requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function setLeaderboardOptIn(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const show = formData.get("show") === "on";
  const supabase = await createClient();
  const { error } = await supabase.from("gamification_prefs").upsert({ student_id: user.studentId, show_on_leaderboard: show, updated_at: new Date().toISOString() });
  if (error) return dbError(error);
  return ok(show ? "You are on your batch leaderboard." : "You are no longer shown on the leaderboard.");
}

export async function saveBadge(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({
    key: z.string().regex(/^[a-z0-9_]{3,40}$/),
    name: z.string().min(2, "At least 2 characters").max(60),
    description: z.string().min(3, "Describe what earns it").max(300),
    threshold: z.coerce.number("Enter a number").int("Whole number").min(1, "At least 1").max(100000),
    enabled: z.enum(["on", "off"]),
  }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("badges").update({ name: v.name, description: v.description, threshold: v.threshold, enabled: v.enabled === "on" }).eq("key", v.key).select("key");
  if (error) return dbError(error);
  if (!data?.length) return fail("Badge not found.");
  return ok("Saved. Awards run every hour, or use Award now.");
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- ActionForm passes (prev, formData)
export async function runBadgeAwards(_: Prev, _formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_badge_awards");
  if (error) return dbError(error);
  return ok(data ? `${data} badge${data === 1 ? "" : "s"} awarded.` : "No new badges: nobody has newly reached a threshold.");
}

export async function revokeBadge(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), reason: z.string().min(5, "Give a reason (5+ characters)").max(300), restore: z.string().optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_badge", { p_award: parsed.data.id, p_reason: parsed.data.reason, p_restore: parsed.data.restore === "1" });
  if (error) return dbError(error);
  return ok(parsed.data.restore === "1" ? "Badge restored." : "Badge revoked.");
}
