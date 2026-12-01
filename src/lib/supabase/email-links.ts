import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/lib/database.types";

/**
 * Anon-key client used only to ask Supabase Auth to email a password-reset link.
 *
 * It uses the implicit flow on purpose. The cookie client (@supabase/ssr) uses PKCE, and a PKCE
 * reset link only works when it is opened (a) in the same browser that asked for it and
 * (b) within 5 minutes of asking: Supabase Auth expires a recovery flow state 5 minutes after it
 * is created, not after the email is opened. Emails from Supabase's built-in mailer often take
 * longer than that, so most reset links failed with "invalid or expired". An admin-sent reset was
 * worse: the PKCE verifier was stored in the admin's browser, so the student's link could never work.
 *
 * With the implicit flow the link is valid for the project's email link lifetime (1 hour by
 * default), from any browser or device, and it lands on /auth/callback with the session in the
 * URL fragment, exactly like invitation links (see src/app/auth/callback/hash-session.tsx).
 */
export function createEmailLinkClient() {
  return createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
