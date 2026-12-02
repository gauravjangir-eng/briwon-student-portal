import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "@/lib/env";

const PROTECTED = ["/admin", "/trainer", "/student", "/academics", "/students", "/announcements", "/notifications", "/account", "/set-password"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not remove: refreshes the session when it has expired and validates the JWT.
  // getClaims() checks the signature locally with Supabase's cached public keys, so this no longer
  // costs a round trip to Supabase Auth on every request and link prefetch (the main source of
  // lag when moving between pages). Legacy shared-secret projects fall back to the server check.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  const path = request.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  // Two-step sign-in: someone with an authenticator set up must enter a code before
  // using the portal or downloading files (aal1 → aal2). Read from the session, no network call.
  const needsCode = PROTECTED.some((p) => path === p || path.startsWith(p + "/")) || path.startsWith("/api/");
  if (user && needsCode) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      if (path.startsWith("/api/")) return NextResponse.json({ error: "Enter your sign-in code first" }, { status: 401 });
      const url = request.nextUrl.clone();
      url.pathname = "/mfa";
      url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
      return NextResponse.redirect(url);
    }
  }
  return response;
}
