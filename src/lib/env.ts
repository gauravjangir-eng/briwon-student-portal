/** Public env (safe in the browser). Server-only secrets live in supabase/admin.ts. */

const LOCAL_HOST = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i;

// Trimmed: a space or newline pasted into Vercel would otherwise break the URL or key.
// A trailing slash or a pasted API path (/rest/v1, /auth/v1) is removed: it is still the same project.
const rawSupabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/, "");
// Either name works: the legacy "anon" key or the newer publishable key (sb_publishable_…).
const rawSupabaseKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();

/**
 * What is wrong with the public Supabase settings of this build, as messages that name the variable
 * but never include its value. Empty when the settings look usable.
 */
export function supabaseConfigProblems(url: string, key: string): string[] {
  const URL_VAR = "NEXT_PUBLIC_SUPABASE_URL";
  const KEY_VAR = "NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)";
  const problems: string[] = [];
  let host = "";
  if (!url) problems.push(`${URL_VAR} is missing.`);
  else if (/YOUR-PROJECT/i.test(url)) problems.push(`${URL_VAR} is still the example value from .env.example.`);
  else {
    try {
      const u = new URL(url);
      host = u.hostname.toLowerCase();
      if (!/^https?:$/.test(u.protocol)) problems.push(`${URL_VAR} must start with https://.`);
      else if (/(^|\.)supabase\.com$/.test(host)) problems.push(`${URL_VAR} is a Supabase dashboard address. Use the Project URL (https://<project-ref>.supabase.co).`);
      else if (u.pathname !== "/" && u.pathname !== "") problems.push(`${URL_VAR} should be only the Project URL (https://<project-ref>.supabase.co), without a path.`);
    } catch {
      problems.push(`${URL_VAR} is not a valid URL. Use the Project URL (https://<project-ref>.supabase.co).`);
    }
  }
  if (!key) problems.push(`${KEY_VAR} is missing.`);
  else if (/^your-/i.test(key)) problems.push(`${KEY_VAR} is still the example value from .env.example.`);
  else {
    const claims = jwtClaims(key);
    // A secret / service-role key in a NEXT_PUBLIC_ variable is sent to every browser: refuse to use it.
    if (key.startsWith("sb_secret_") || claims?.role === "service_role") {
      problems.push(`${KEY_VAR} holds a secret (service-role) key. Replace it with the anon or publishable key, and rotate the secret key in Supabase because it was exposed to browsers.`);
    } else {
      const ref = typeof claims?.ref === "string" ? claims.ref.toLowerCase() : null;
      const hostRef = host.endsWith(".supabase.co") ? host.split(".")[0] : null;
      if (ref && hostRef && ref !== hostRef) problems.push(`${KEY_VAR} belongs to a different Supabase project than ${URL_VAR}. Copy both from the same project.`);
    }
  }
  return problems;
}

/** Claims of a legacy JWT API key, or null for other key formats. Works in Node, Edge and browsers. */
function jwtClaims(key: string): Record<string, unknown> | null {
  const part = key.split(".")[1];
  if (!key.startsWith("eyJ") || !part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    return JSON.parse(atob(b64)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const supabaseProblems = supabaseConfigProblems(rawSupabaseUrl, rawSupabaseKey);

export const isSupabaseConfigured = supabaseProblems.length === 0;

export const env = {
  supabaseUrl: rawSupabaseUrl,
  // Never hand a secret key to a Supabase client (see supabaseConfigProblems).
  supabaseAnonKey: isSupabaseConfigured ? rawSupabaseKey : "",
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

/**
 * The portal's public address, used in invite and password-reset links and certificate QR codes.
 * 1. NEXT_PUBLIC_SITE_URL when set, unless it points to localhost on a Vercel build
 *    (a value copied from .env.local by mistake would send every email link to localhost).
 * 2. On Vercel without a usable value: the branch address for Preview, the production
 *    address for Production, so links always point at the deployment that sent them.
 * 3. Otherwise (local development): http://localhost:3000.
 */
export function resolveSiteUrl(e: Record<string, string | undefined>): string {
  const onVercel = Boolean(e.VERCEL || e.NEXT_PUBLIC_VERCEL_ENV || e.VERCEL_ENV);
  const configured = e.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && !(onVercel && LOCAL_HOST.test(configured))) return configured.replace(/\/+$/, "");
  if (onVercel) {
    const vercelEnv = e.NEXT_PUBLIC_VERCEL_ENV ?? e.VERCEL_ENV;
    const host = vercelEnv === "production"
      ? e.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ?? e.VERCEL_PROJECT_PRODUCTION_URL
      : e.NEXT_PUBLIC_VERCEL_BRANCH_URL ?? e.VERCEL_BRANCH_URL ?? e.NEXT_PUBLIC_VERCEL_URL ?? e.VERCEL_URL;
    if (host) return `https://${host.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}
