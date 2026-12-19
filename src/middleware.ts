import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { env } from "@/lib/env";
import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE, isDeviceToken, newDeviceToken } from "@/lib/device";

/**
 * Content-Security-Policy with a fresh nonce per request. Next.js reads the nonce from the request's
 * CSP header and puts it on its own scripts, so only scripts we serve can run. The Supabase origin is
 * allowed for data calls and direct file uploads. Without frame-src, frames fall back to default-src
 * ('self') and every embedded lesson video was blocked.
 */
function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV !== "production";
  let supabase = "";
  try { supabase = new URL(env.supabaseUrl).origin; } catch {}
  const supabaseWs = supabase.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${supabaseWs}${dev ? " ws: http://localhost:* http://127.0.0.1:*" : ""}`,
    // Lesson videos: only the players embeddableVideo() (src/lib/lms.ts) builds links for.
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://drive.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", csp);
  // One-device sign-in: every browser gets a long-lived random id (see src/lib/device.ts).
  let deviceToken: string | null = null;
  if (!isDeviceToken(request.cookies.get(DEVICE_COOKIE)?.value)) {
    deviceToken = newDeviceToken();
    request.cookies.set(DEVICE_COOKIE, deviceToken);
  }
  const response = await updateSession(request);
  response.headers.set("Content-Security-Policy", csp);
  if (deviceToken) {
    response.cookies.set(DEVICE_COOKIE, deviceToken, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DEVICE_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
