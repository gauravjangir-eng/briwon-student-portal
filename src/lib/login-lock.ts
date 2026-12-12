import "server-only";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { LOCK_AFTER_FAILURES, LOCK_MINUTES, isLocked } from "@/lib/login-lock-rule";

/**
 * Per-account lock after too many wrong passwords (see login-lock-rule.ts). Counted from the
 * `login_failed` rows the sign-in already writes to security_events, so no new table is needed.
 * Per account, not per IP: the whole academy shares one WiFi address, so an IP limit would lock
 * every student out because of one person. Fails open: a database hiccup never blocks sign-in.
 */
export async function loginLocked(email: string): Promise<boolean> {
  if (!hasServiceRoleKey()) return false;
  try {
    const admin = createAdminClient();
    const { data: profileId } = await admin.rpc("profile_id_for_email", { p_email: email });
    if (!profileId) return false;
    const since = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
    const { data, error } = await admin.from("security_events").select("event_type, created_at")
      .eq("profile_id", profileId as string).in("event_type", ["login_failed", "login_success", "password_changed"])
      .gte("created_at", since).order("created_at", { ascending: false }).limit(LOCK_AFTER_FAILURES + 1);
    if (error) return false;
    return isLocked(data ?? []);
  } catch {
    return false;
  }
}
