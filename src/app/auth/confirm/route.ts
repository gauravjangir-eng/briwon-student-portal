import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath, type LinkError } from "@/lib/redirects";

const OTP_TYPES: EmailOtpType[] = ["invite", "recovery", "magiclink", "signup", "email", "email_change"];

/** Handles invitation, password-recovery and magic links: token_hash, PKCE code, or (default Supabase templates) a session in the URL fragment, passed on to /auth/callback. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = OTP_TYPES.includes(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/set-password");
  const fail = (reason: LinkError) => NextResponse.redirect(`${origin}/login?error=${reason}`);

  // Supabase sends expired or already-used links back with ?error=…&error_code=…
  if (searchParams.has("error") || searchParams.has("error_code")) return fail("link");

  // No token in the query: Supabase's default templates put the session in the URL fragment,
  // which only the browser can read. The browser keeps the fragment across this redirect.
  if (!(tokenHash && type) && !code) {
    return NextResponse.redirect(`${origin}/auth/callback?next=${encodeURIComponent(next)}`);
  }
  if (!isSupabaseConfigured) return fail("config");

  try {
    const supabase = await createClient();
    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (error) return fail("link");
    } else if (code) {
      // Older (PKCE) reset links carry the flow id; pass it so the matching verifier cookie is used.
      const flowId = searchParams.get("sb_flow_id") ?? undefined;
      const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
      // The reset link was opened in another browser than the one that asked for it.
      if (error) return fail(error.code === "pkce_code_verifier_not_found" ? "browser" : "link");
    }
  } catch (e) {
    console.error("[auth/confirm]", e instanceof Error ? e.name : "unknown error");
    return fail("link");
  }
  return NextResponse.redirect(`${origin}${next}`);
}
