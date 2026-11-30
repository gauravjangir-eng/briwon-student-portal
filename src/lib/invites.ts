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

const LINK_ACTIONS = ["invite", "password_reset_sent", "setup_link"];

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
