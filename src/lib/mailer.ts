import "server-only";
import nodemailer from "nodemailer";

/**
 * The portal's own email sender, through any SMTP server. Free option: a Gmail account with an
 * App Password (Google Account → Security → 2-Step Verification → App passwords).
 *
 *   SMTP_USER=academy@gmail.com
 *   SMTP_PASS=<16-letter app password>
 *   SMTP_HOST=smtp.gmail.com   (optional, this is the default)
 *   SMTP_PORT=465              (optional, this is the default)
 *   MAIL_FROM="Briwon Academy <academy@gmail.com>"  (optional, defaults to SMTP_USER)
 *
 * Without these, the portal falls back to Supabase's own invitation email.
 */
const cfg = () => ({
  host: (process.env.SMTP_HOST || "smtp.gmail.com").trim(),
  port: Number(process.env.SMTP_PORT || 465),
  user: (process.env.SMTP_USER ?? "").trim(),
  // Gmail shows app passwords with spaces; they work without them too.
  pass: (process.env.SMTP_PASS ?? "").replace(/\s+/g, ""),
  from: (process.env.MAIL_FROM ?? "").trim(),
});

export const isMailerConfigured = () => {
  const c = cfg();
  return Boolean(c.user && c.pass);
};

/** Sends one email. Returns false (and logs only the error code) when it could not be sent. */
export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
  const c = cfg();
  if (!c.user || !c.pass) return false;
  try {
    const transport = nodemailer.createTransport({
      host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass },
    });
    await transport.sendMail({ from: c.from || `Briwon Academy <${c.user}>`, to, subject, text, html });
    return true;
  } catch (e) {
    const err = e as { code?: string; responseCode?: number };
    console.error("[mail]", err.code ?? "error", err.responseCode ?? "");
    return false;
  }
}
