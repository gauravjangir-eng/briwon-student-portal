"use client";
import { useEffect } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath, type LinkError } from "@/lib/redirects";

/**
 * Supabase's default email templates (used when the hosted project has no custom SMTP, so its
 * templates cannot be edited) send invite links that come back with the session in the URL
 * fragment: #access_token=…&refresh_token=…&type=invite. The fragment never reaches the server,
 * so it is read here, stored as the usual session cookies, and the user continues to `next`.
 *
 * passive: only act when the fragment holds a session or an auth error (used on the homepage,
 * where Supabase sends the link when the redirect address is not on its allow list).
 *
 * Every failure ends on the sign-in page with a reason instead of throwing: an exception here
 * would replace the whole page with Next.js's "client-side exception" screen.
 */
export function HashSession({ next, passive = false }: { next: string; passive?: boolean }) {
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const hasError = hash.has("error") || hash.has("error_code");
    if (passive && !accessToken && !hasError) return;

    // location.replace also drops the fragment, so the tokens do not stay in the address bar or history.
    const fail = (reason: LinkError) => window.location.replace(`/login?error=${reason}`);
    if (!accessToken || !refreshToken) return fail("link");
    if (!isSupabaseConfigured) return fail("config");

    const target = safeNextPath(next, "/set-password");
    // The Supabase browser library is loaded only when the address really carries a session,
    // so the homepage doesn't download it for every visitor.
    import("@/lib/supabase/client")
      .then(({ createClient }) => {
        let supabase;
        try {
          supabase = createClient();
        } catch {
          return fail("config");
        }
        return supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
          .then(({ error }) => (error ? fail("link") : window.location.replace(target)));
      })
      .catch(() => fail("link"));
  }, [next, passive]);
  return null;
}
