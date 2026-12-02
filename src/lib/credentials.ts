import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { generatePassword } from "@/lib/login-id";
import { findExistingAccount, staffEmailMessage } from "@/lib/invites";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

/**
 * NOT a server action module: no role check here, so every caller must run requireRole("admin") first.
 *
 * Creates the Supabase Auth account for a student / mentor record (or gives an existing account a new
 * password) and returns the username + password once, for the admin to hand over. The database trigger
 * creates the profile, links the record and generates the username, so nothing has to be done in the
 * Supabase or Vercel dashboards. The person must choose their own password at first sign-in.
 */
export async function issueCredentials(
  kind: "student" | "mentor",
  r: { id: string; full_name: string; email: string; profile_id: string | null; code: string | null },
): Promise<ActionResult> {
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY in Vercel's environment variables (one-time setup).");
  const admin = createAdminClient();
  const supabase = await createClient();
  const password = generatePassword();
  let profileId = r.profile_id;
  let created = false;

  if (profileId) {
    const { data: p } = await supabase.from("profiles").select("role, is_active").eq("id", profileId).maybeSingle();
    if (p?.role === "admin") return fail("Admin accounts are not managed from this page.");
    if (p && !p.is_active) return fail("This account is deactivated. Activate it first.");
    const { error } = await admin.auth.admin.updateUserById(profileId, { password, email_confirm: true });
    if (error) { console.error("[credentials]", error.code ?? error.name); return fail("Could not set the new password. Please try again."); }
  } else {
    const existing = await findExistingAccount(r.email);
    if (existing.kind === "staff" && kind === "student") return fail(staffEmailMessage(existing));
    const { data, error } = await admin.auth.admin.createUser({
      email: r.email, password, email_confirm: true, user_metadata: { full_name: r.full_name },
    });
    if (error || !data.user) {
      if (/already been registered|already exists/i.test(error?.message ?? "")) return fail("A portal account already uses this email but is not linked to this record. Contact support to link it.");
      console.error("[credentials]", error?.code ?? error?.name);
      return fail("Could not create the login. Please try again.");
    }
    profileId = data.user.id;
    created = true;
  }

  // Ask for their own password at first sign-in (service role: the profile guard allows it).
  const { data: profile } = await admin.from("profiles").update({ must_change_password: true }).eq("id", profileId).select("username").maybeSingle();
  if (kind === "student" && created) await supabase.from("students").update({ invited_at: new Date().toISOString() }).eq("id", r.id);
  // The password itself is never logged or stored by the portal.
  await supabase.rpc("log_action", { p_action: "credentials_generated", p_entity: "auth_user", p_entity_id: profileId, p_details: { kind, code: r.code, created } });

  return ok(created ? "Login created." : "New password set. The old password no longer works.", {
    username: profile?.username ?? "", password, email: r.email, code: r.code ?? "", loginUrl: `${env.siteUrl}/login`, name: r.full_name,
  });
}
