"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function endUserSessions(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ profile_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_end_user_sessions", { p_profile: parsed.data.profile_id });
  if (error) return dbError(error);
  return ok(`${data ?? 0} session(s) ended. The person must sign in again (an open page stops working within an hour at most).`);
}

const PARAM_KEYS = ["hours_waiting", "hours_before", "minutes_before", "days_waiting", "days_before", "hours_unassigned"] as const;

/** Security page: two-step sign-in rule for admins and the idle sign-out time. */
export async function saveAdminSignInRules(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(z.object({
    require_admin_mfa: z.enum(["on", "off"]),
    admin_idle_minutes: z.coerce.number().int("Whole minutes only").min(0).max(480, "At most 480 minutes (8 hours)"),
  }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  // Turning the rule on while you have no two-step yourself would lock you out of every page but Account.
  if (v.require_admin_mfa === "on" && !me.hasMfa) return fail("Set up two-step sign-in on your own Account page first, then turn this rule on.");
  if (v.admin_idle_minutes > 0 && v.admin_idle_minutes < 5) return fail("Use 5 minutes or more (or 0 to switch it off).", { admin_idle_minutes: ["5 or more, or 0"] });
  const supabase = await createClient();
  const { error } = await supabase.from("academy_settings").update({ require_admin_mfa: v.require_admin_mfa === "on", admin_idle_minutes: v.admin_idle_minutes }).eq("id", 1);
  if (error) return dbError(error);
  return ok("Admin sign-in rules saved.");
}

export async function saveWorkflow(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const shape = Object.fromEntries(PARAM_KEYS.map((k) => [k, z.coerce.number().int().min(1).max(720).optional()]));
  const parsed = parseForm(z.object({ key: z.string().regex(/^[a-z_]{3,40}$/), enabled: z.enum(["on", "off"]).optional(), interval_minutes: z.coerce.number().int().min(15).max(10080), ...shape }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data as Record<string, unknown> & { key: string; enabled?: string; interval_minutes: number };
  const supabase = await createClient();
  const { data: rule } = await supabase.from("workflow_rules").select("params").eq("key", v.key).maybeSingle();
  if (!rule) return fail("Workflow not found.");
  const params = { ...(rule.params as Record<string, number>) };
  for (const k of PARAM_KEYS) if (k in params && typeof v[k] === "number") params[k] = v[k] as number;
  const { error } = await supabase.from("workflow_rules").update({ enabled: v.enabled === "on", interval_minutes: v.interval_minutes, params }).eq("key", v.key);
  if (error) return dbError(error);
  return ok(v.enabled === "on" ? "Workflow saved and switched on." : "Workflow saved (off).");
}

export async function runWorkflowNow(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ key: z.string().regex(/^[a-z_]{3,40}$/) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_workflow_now", { p_key: parsed.data.key });
  if (error) return dbError(error);
  const run = data as { status: string; items: number; error: string | null };
  return run.status === "success" ? ok(`Done: ${run.items} reminder(s) sent. Already-sent reminders are never repeated.`) : fail(`Run failed: ${run.error ?? "unknown error"}`);
}
