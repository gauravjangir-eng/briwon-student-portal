"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Supabase's default email templates (used when the hosted project has no custom SMTP, so its
 * templates cannot be edited) send invite links that come back with the session in the URL
 * fragment: #access_token=…&refresh_token=…&type=invite. The fragment never reaches the server,
 * so it is read here, stored as the usual session cookies, and the user continues to `next`.
 *
 * passive: only act when the fragment holds a session or an auth error (used on the homepage,
 * where Supabase sends the link when the redirect address is not on its allow list).
 */
export function HashSession({ next, passive = false }: { next: string; passive?: boolean }) {
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const hasError = hash.has("error") || hash.has("error_code");
    if (passive && !accessToken && !hasError) return;

    const safeNext = /^\/(?![/\\])/.test(next) ? next : "/set-password";
    if (!accessToken || !refreshToken) {
      window.location.replace("/login?error=link");
      return;
    }
    createClient().auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(({ error }) => {
      window.location.replace(error ? "/login?error=link" : safeNext);
    });
  }, [next, passive]);
  return null;
}
