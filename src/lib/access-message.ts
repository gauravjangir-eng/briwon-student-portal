/**
 * "Aapko access diya gaya hai" message for a new mentor / student, shared by email and WhatsApp.
 * Pure functions (no server imports) so the same text is used in emails, in the browser and in tests.
 */

export type AccessInfo = {
  name: string;
  /** "mentor" or "student": shown in the message */
  kind: "mentor" | "student" | "admin";
  /** Portal login page, e.g. https://portal.example.com/login */
  loginUrl: string;
  /** One-time "set your password" link, when there is one */
  setupLink?: string | null;
  /** Mentor ID or Student ID */
  code?: string | null;
  /** Login made right away by the portal: username and temporary password */
  username?: string | null;
  password?: string | null;
  /** False when the admin chose a password the person keeps */
  mustChange?: boolean;
};

export const ACCESS_SUBJECT = "Aapko Briwon Academy portal ka access diya gaya hai";

const roleLabel = (k: AccessInfo["kind"]) => (k === "mentor" ? "Mentor" : k === "admin" ? "Admin" : "Student");

/** Plain-text message (Hinglish), used for WhatsApp and as the email body. */
export function accessMessage(a: AccessInfo): string {
  const lines = [
    `Namaste ${a.name},`,
    `Aapko Briwon Academy portal ka ${roleLabel(a.kind)} access diya gaya hai.`,
    "",
  ];
  if (a.password) {
    lines.push(`Login: ${a.loginUrl}`, `Username: ${a.username ?? ""}`, `Password: ${a.password}`);
    if (a.code) lines.push(`${roleLabel(a.kind)} ID: ${a.code}`);
    lines.push("", a.mustChange === false ? "Password kisi ke saath share na karein. Account page se kabhi bhi badal sakte hain." : "Pehli baar login karne par apna naya password set karein.", "", "Koi problem ho to academy office se contact karein.", "Briwon Academy");
    return lines.join("\n");
  }
  if (a.setupLink) {
    lines.push("1. Account activate karne ke liye yeh link kholein aur \"Activate my account\" dabayein. Aapka username aur password wahin ban jayega (link sirf ek baar chalega):", a.setupLink, "", `2. Uske baad yahan login karein: ${a.loginUrl}`);
  } else {
    lines.push(`Login karein: ${a.loginUrl}`, "Activate karne ka link aapke email par bheja gaya hai. Use kholkar \"Activate my account\" dabayein, username aur password wahin mil jayega.");
  }
  if (a.code) lines.push(`${roleLabel(a.kind)} ID: ${a.code}`);
  lines.push("", "Koi problem ho to academy office se contact karein.", "Briwon Academy");
  return lines.join("\n");
}

/**
 * Indian mobile number in WhatsApp's format (country code, digits only), or null when it does not look
 * like a phone number. 10-digit numbers get 91 in front; numbers that already have a country code are kept.
 */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

/** Free click-to-chat link (wa.me) with the message filled in. Without a usable number WhatsApp asks whom to send it to. */
export function whatsappUrl(phone: string | null | undefined, text: string): string {
  const n = whatsappNumber(phone);
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(text)}`;
}

/** Opens the admin's own mail app with the access email filled in (fallback when the portal cannot send email itself). */
export function mailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Simple HTML version of the access email. */
export function accessEmailHtml(a: AccessInfo): string {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const button = (href: string, label: string) =>
    `<p><a href="${esc(href)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;
  return [
    `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0f172a;max-width:520px">`,
    `<p>Namaste ${esc(a.name)},</p>`,
    `<p><strong>Aapko Briwon Academy portal ka ${roleLabel(a.kind)} access diya gaya hai.</strong></p>`,
    a.setupLink
      ? `<p>Account activate karne ke liye neeche button dabayein, phir &quot;Activate my account&quot; dabayein. Aapka username aur password wahin ban jayega. Yeh link sirf ek baar chalega.</p>${button(a.setupLink, "Account activate karein")}<p>Uske baad yahan login karein: <a href="${esc(a.loginUrl)}">${esc(a.loginUrl)}</a></p>`
      : `<p>Login karein:</p>${button(a.loginUrl, "Portal kholein")}`,
    a.code ? `<p>${roleLabel(a.kind)} ID: <strong>${esc(a.code)}</strong></p>` : "",
    `<p style="color:#64748b">Koi problem ho to academy office se contact karein.<br>Briwon Academy</p>`,
    `</div>`,
  ].join("");
}
