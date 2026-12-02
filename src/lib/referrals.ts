/** Helpers for student referral links. Safe to use in browser and server code. */

const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** Normalises a code from a URL (case-insensitive) and returns null if it cannot be a referral code. */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The public address a student shares with friends. */
export function referralLink(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/refer/${encodeURIComponent(code)}`;
}

/** A WhatsApp share link with a ready-made message. */
export function whatsappShareUrl(link: string, studentName?: string | null): string {
  const first = studentName?.trim().split(/\s+/)[0];
  const text = `${first ? `${first} here! ` : ""}I study at Briwon Academy. If you want to join a course, fill this short form and the academy will contact you: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Only the first name of the referrer is shown on the public page. */
export const firstName = (fullName: string | null | undefined) => fullName?.trim().split(/\s+/)[0] ?? "";
