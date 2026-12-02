import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

/**
 * Account emails and links. NOT a server action module: these helpers do no role check of their own,
 * so every caller must run requireRole("admin") first.
 */

/** Where invitation, set-password and reset links land. */
export const setPasswordRedirect = () => `${env.siteUrl}/auth/confirm?next=/set-password`;

const LINK_ACTIONS = ["invite", "password_reset_sent", "setup_link", "credentials_generated"];

/** Max 30 invitations / reset emails / setup links per admin per hour. Returns an error result when over the limit. */
export async function overLinkLimit(): Promise<ActionResult | null> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data: me } = await supabase.auth.getUser();
  const { count } = await supabase.from("audit_logs").select("id", { count: "exact", head: true })
    .in("action", LINK_ACTIONS).eq("actor_id", me.user!.id).gte("created_at", since);
  return (count ?? 0) >= 30 ? fail("Limit reached (30 invitations or links per hour). Please try again later.") : null;
}

/** Sends a Supabase Auth invitation. Also re-sends to an account that was invited but never accepted. */
export async function sendInvite(email: string, fullName: string): Promise<ActionResult> {
  if (!hasServiceRoleKey()) return fail("Invitations need SUPABASE_SERVICE_ROLE_KEY on the server. The record was saved; send the invite once it is configured.");
  const limited = await overLinkLimit();
  if (limited) return limited;
  const supabase = await createClient();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: setPasswordRedirect(),
  });
  if (error) {
    if (/already been registered|already exists/i.test(error.message)) return fail("This person has already set up their account. Use Reset password instead.");
    if (/rate limit/i.test(error.message)) return fail("Supabase's email limit was reached. Use \"Copy setup link\" instead, or try again in an hour.");
    console.error("[invite]", error);
    return fail("Could not send the invitation. Check the email settings in Supabase.");
  }
  await supabase.rpc("log_action", { p_action: "invite", p_entity: "auth_user", p_entity_id: email, p_details: {} });
  return ok(`Invitation sent to ${email}.`);
}

export type ExistingAccount =
  | { kind: "none" }
  /** A student record already uses this email. */
  | { kind: "student_record"; studentId: string; code: string }
  /** A trainer / mentor record or a staff portal account uses this email. */
  | { kind: "staff"; label: string }
  /** A student portal account exists (e.g. created earlier) but no student record is linked to it yet. */
  | { kind: "unlinked_student_account"; profileId: string };

/**
 * Looks for anything that already uses this email, so an admission never creates a second account
 * for the same person. Reads with the admin's own session (RLS lets admins read every profile).
 * Callers must have run requireRole("admin").
 */
export async function findExistingAccount(email: string): Promise<ExistingAccount> {
  const e = email.trim().toLowerCase();
  const supabase = await createClient();
  const [{ data: student }, { data: trainer }, { data: profile }] = await Promise.all([
    supabase.from("students").select("id, student_code").eq("email", e).maybeSingle(),
    supabase.from("trainers").select("id, trainer_code").eq("email", e).maybeSingle(),
    supabase.from("profiles").select("id, role").eq("email", e).maybeSingle(),
  ]);
  if (student) return { kind: "student_record", studentId: student.id, code: student.student_code ?? "no ID" };
  if (trainer) return { kind: "staff", label: `a mentor (${trainer.trainer_code})` };
  if (profile && profile.role !== "student") return { kind: "staff", label: profile.role === "admin" ? "an admin account" : `a ${profile.role} account` };
  if (profile) {
    // A student account that is already linked to another student record (whose email was changed later)
    const { data: linked } = await supabase.from("students").select("id, student_code").eq("profile_id", profile.id).maybeSingle();
    if (linked) return { kind: "student_record", studentId: linked.id, code: linked.student_code ?? "no ID" };
    return { kind: "unlinked_student_account", profileId: profile.id };
  }
  return { kind: "none" };
}

/** Message for a new trainer / mentor whose email is already used by someone, or "" when it is free. */
export function staffEmailMessage(e: ExistingAccount): string {
  if (e.kind === "student_record") return `This email belongs to student ${e.code}. Use a different email for the mentor account.`;
  if (e.kind === "unlinked_student_account") return "This email already has a student portal account. Use a different email for the mentor account.";
  if (e.kind === "staff") return `This email already belongs to ${e.label}.`;
  return "";
}
