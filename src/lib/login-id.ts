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

/** Readable, random password that meets the portal's rules (letters + numbers, 10 characters). */
export function generatePassword(length = 10): string {
  // No look-alike characters (0/O, 1/l/I) so it can be read out or typed from a phone screen.
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const chars = [pick(letters), pick(digits), ...Array.from({ length: Math.max(length, 8) - 2 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Uniform random integer in [0, n), without modulo bias. */
function randomInt(n: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

const pick = (set: string) => set[randomInt(set.length)];
