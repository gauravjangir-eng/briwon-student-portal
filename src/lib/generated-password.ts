import { randomInt } from "node:crypto";

// No 0/O, 1/l/I: easy to read out or type from a phone screen.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

/**
 * A random password like "Kq7m-Xw3p-9Rtd" (12 random characters, ~70 bits) that always has a letter
 * and a number, so it passes the portal's password rule. Shown once to the account owner only;
 * never stored or logged by the portal.
 */
export function generatePassword(): string {
  const pick = (set: string) => set[randomInt(set.length)]!;
  for (;;) {
    const chars = Array.from({ length: 12 }, () => pick(ALL));
    const s = chars.join("");
    if (/[A-Za-z]/.test(s) && /\d/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
  }
}
