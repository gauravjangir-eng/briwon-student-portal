/** Public env (safe in the browser). Server-only secrets live in supabase/admin.ts. */

const LOCAL_HOST = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i;

export const env = {
  // Trimmed: a space or newline pasted into Vercel would otherwise break the URL or key.
  supabaseUrl: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, ""),
  // Either name works: the legacy "anon" key or the newer publishable key (sb_publishable_…).
  supabaseAnonKey: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim(),
  // Each variable is read by its literal name so Next.js can inline the public ones in browser code.
  siteUrl: resolveSiteUrl({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_VERCEL_BRANCH_URL: process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL,
    NEXT_PUBLIC_VERCEL_URL: process.env.NEXT_PUBLIC_VERCEL_URL,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  }),
};

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseAnonKey && !env.supabaseUrl.includes("YOUR-PROJECT"),
);

/**
 * The portal's public address, used in invite and password-reset links and certificate QR codes.
 * 1. NEXT_PUBLIC_SITE_URL when set, unless it points to localhost on a Vercel build
 *    (a value copied from .env.local by mistake would send every email link to localhost).
 * 2. On Vercel without a usable value: the production address (also on Preview builds), falling
 *    back to the branch address only when Vercel gives no production address.
 * 3. Otherwise (local development): http://localhost:3000.
 */
export function resolveSiteUrl(e: Record<string, string | undefined>): string {
  const onVercel = Boolean(e.VERCEL || e.NEXT_PUBLIC_VERCEL_ENV || e.VERCEL_ENV);
  const configured = e.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && !(onVercel && LOCAL_HOST.test(configured))) return configured.replace(/\/+$/, "");
  if (onVercel) {
    // Always the production address when Vercel provides it: preview builds share the production
    // database, and preview URLs sit behind Vercel's login, so a student opening a link from a
    // preview build would hit "Log in to Vercel" instead of the portal.
    const host = e.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ?? e.VERCEL_PROJECT_PRODUCTION_URL
      ?? e.NEXT_PUBLIC_VERCEL_BRANCH_URL ?? e.VERCEL_BRANCH_URL ?? e.NEXT_PUBLIC_VERCEL_URL ?? e.VERCEL_URL;
    if (host) return `https://${host.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}
