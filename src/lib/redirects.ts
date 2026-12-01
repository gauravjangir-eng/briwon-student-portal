/**
 * The same-site path to continue to after a sign-in or an email link, or `fallback`.
 * Rejects anything a browser could read as another site: absolute URLs, `//host`, `/\host`,
 * and control characters (browsers drop tabs and newlines, so `/\t/host` becomes `//host`).
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}

/** Reasons shown on the sign-in page after an email link could not be used (`/login?error=…`). */
export const LINK_ERRORS = {
  link: "That link is invalid or has expired. Ask the academy to resend your invitation, or reset your password.",
  browser: "Open the reset link in the same browser where you asked for it, or request a new link below.",
  config: "This deployment is not connected to Supabase yet, so the link could not be used. Ask the academy to finish the setup, then request a new link.",
} as const;

export type LinkError = keyof typeof LINK_ERRORS;
