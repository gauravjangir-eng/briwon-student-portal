/** What someone typed in the sign-in box: an email, a Student / Mentor ID, or a username. */
export type LoginId = { kind: "email" | "code" | "username"; value: string };

const USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,31}$/;
const CODE_RE = /^BRI-(?:M-|TRN-)?\d{4}-\d{3,6}$/;

export function classifyLogin(input: string): LoginId | null {
  const v = input.trim();
  if (!v) return null;
  if (v.includes("@")) return { kind: "email", value: v.toLowerCase() };
  const upper = v.toUpperCase();
  if (CODE_RE.test(upper)) return { kind: "code", value: upper };
  const lower = v.toLowerCase();
  return USERNAME_RE.test(lower) ? { kind: "username", value: lower } : null;
}
