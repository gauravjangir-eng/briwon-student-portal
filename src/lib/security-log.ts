import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { clientIpFromHeaders } from "@/lib/network";
import { scrubText } from "@/lib/scrub";

/**
 * Security and error logging (M. Security monitoring). Best effort: never throws, never blocks a sign-in.
 * Never logs passwords, tokens or keys. IP addresses and unknown login names are stored only as salted hashes.
 * Needs SUPABASE_SERVICE_ROLE_KEY (the tables are written only by the server).
 */
const SALT = process.env.SECURITY_LOG_SALT || "briwon-security-v1";
export const hashValue = (kind: string, value: string) => createHash("sha256").update(`${SALT}:${kind}:${value.trim().toLowerCase()}`).digest("hex").slice(0, 32);

export type SecurityEvent = "login_success" | "login_failed" | "logout" | "login_inactive" | "device_blocked" | "password_changed" | "mfa_failed" | "idle_logout";

async function requestMeta() {
  try {
    const h = await headers();
    const ip = clientIpFromHeaders(h);
    return { ipHash: ip ? hashValue("ip", ip) : null, userAgent: (h.get("user-agent") ?? "").slice(0, 200) || null };
  } catch {
    return { ipHash: null, userAgent: null };
  }
}

export async function logSecurityEvent(event: SecurityEvent, opts: { profileId?: string | null; email?: string | null; login?: string | null; details?: Record<string, string | number | boolean> } = {}) {
  if (!hasServiceRoleKey()) return;
  try {
    const admin = createAdminClient();
    const meta = await requestMeta();
    let profileId = opts.profileId ?? null;
    if (!profileId && opts.email) {
      const { data } = await admin.rpc("profile_id_for_email", { p_email: opts.email });
      profileId = (data as string | null) ?? null;
    }
    const { error } = await admin.rpc("log_security_event", {
      p_event: event, p_profile: profileId ?? null!, p_login_hash: !profileId && opts.login ? hashValue("login", opts.login) : null!,
      p_ip_hash: meta.ipHash ?? null!, p_user_agent: meta.userAgent ?? null!, p_details: opts.details ?? {},
    });
    if (error && error.code !== "PGRST202") console.error("[security-log]", error.code);
  } catch (e) {
    console.error("[security-log]", e instanceof Error ? e.name : "error");
  }
}

export async function logAppError(source: string, err: { message?: string; code?: string } | unknown, opts: { path?: string; profileId?: string | null } = {}) {
  if (!hasServiceRoleKey()) return;
  try {
    const e = (err ?? {}) as { message?: string; code?: string; name?: string };
    const message = scrubText(String(e.message ?? e.name ?? "Unknown error"));
    await createAdminClient().rpc("log_app_error", { p_source: source.slice(0, 100), p_message: message, p_code: (e.code ?? null)!, p_path: (opts.path ?? null)!, p_profile: (opts.profileId ?? null)! });
  } catch {
    // logging must never break the request
  }
}
