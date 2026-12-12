import "server-only";
import { logSecurityEvent } from "@/lib/security-log";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { createEmailLinkClient } from "@/lib/supabase/email-links";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { isMailerConfigured, sendMail } from "@/lib/mailer";
import { ACCESS_SUBJECT, accessEmailHtml, accessMessage, mailtoUrl, whatsappUrl } from "@/lib/access-message";
import { generatePassword } from "@/lib/generated-password";

/**
 * Account emails and links. NOT a server action module: these helpers do no role check of their own,
 * so every caller must run requireRole("admin") first.
 */

/** Where invitation, set-password and reset links land. */
export const setPasswordRedirect = () => `${env.siteUrl}/auth/confirm?next=/set-password`;

/**
 * The portal's own one-time link for a generateLink() result: opens /auth/confirm on the portal, which
 * verifies the token itself. Unlike Supabase's action_link it never goes through Supabase's redirect
 * check, so it works even when the Site URL / Redirect URLs in Supabase point somewhere else.
 */
export function portalLink(props: { hashed_token?: string; verification_type?: string } | undefined | null): string | null {
  if (!props?.hashed_token || !props.verification_type) return null;
  const q = new URLSearchParams({ token_hash: props.hashed_token, type: props.verification_type, next: "/set-password" });
  return `${env.siteUrl}/auth/confirm?${q}`;
}

const LINK_ACTIONS = ["invite", "password_reset_sent", "setup_link", "credentials_generated"];

/** Max 30 invitations / reset emails / setup links per admin per hour. Returns an error result when over the limit. */
export async function overLinkLimit(): Promise<ActionResult | null> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data: me } = await supabase.auth.getUser();
  const { count } = await supabase.from("audit_logs").select("id", { count: "exact", head: true })
    .in("action", LINK_ACTIONS).eq("actor_id", me.user!.id).gte("created_at", since);
  return (count ?? 0) >= 30 ? fail("Limit reached (30 invitations or links per hour). Please try again later.") : null;
}

export type AccessShare = {
  /** Ready-made "aapko access diya gaya hai" message */
  text: string;
  /** wa.me click-to-chat link with the message filled in (free; the admin presses Send in WhatsApp) */
  whatsappUrl: string;
  /** mailto: link with the same message, for the admin's own mail app */
  mailtoUrl: string;
  /** One-time set-password link, when the portal created one */
  setupLink: string | null;
  /** True when an email was actually sent (by the portal's SMTP or by Supabase) */
  emailed: boolean;
  phone: string | null;
  email: string;
  name: string;
  /** Set when the portal created the login right away: shown to the admin once, never stored. */
  username?: string | null;
  password?: string | null;
  code?: string | null;
};

type Who = { kind?: "mentor" | "student" | "admin"; code?: string | null; phone?: string | null };

/**
 * Gives a person access: sends the "aapko access diya gaya hai" email and returns a ready-made WhatsApp
 * message for the admin to send. Also re-sends to an account that was invited but never accepted.
 *
 * 1. With SMTP configured (see mailer.ts): creates a one-time setup link and emails it from the portal.
 * 2. Otherwise Supabase sends its invitation email. Supabase's built-in email only reaches the Supabase
 *    project's team members and a few emails per hour, so when it refuses, the portal still creates a
 *    setup link that the admin can send by WhatsApp or from their own mail app.
 */
export async function sendInvite(email: string, fullName: string, who: Who = {}): Promise<ActionResult> {
  if (!hasServiceRoleKey()) return fail("Invitations need SUPABASE_SERVICE_ROLE_KEY on the server. The record was saved; send the invite once it is configured.");
  const limited = await overLinkLimit();
  if (limited) return limited;
  const supabase = await createClient();
  const admin = createAdminClient();
  const kind = who.kind ?? "mentor";
  const loginUrl = `${env.siteUrl}/login`;

  const makeLink = async (): Promise<string | null | "registered"> => {
    const { data, error } = await admin.auth.admin.generateLink({
      type: "invite", email, options: { data: { full_name: fullName }, redirectTo: setPasswordRedirect() },
    });
    if (error) {
      if (/already been registered|already exists/i.test(error.message)) return "registered";
      console.error("[invite-link]", error.code ?? error.name);
      return null;
    }
    return portalLink(data.properties);
  };

  let setupLink: string | null = null;
  let emailed = false;
  let note = "";

  if (isMailerConfigured()) {
    const link = await makeLink();
    if (link === "registered") return fail("This person has already set up their account. Use Reset password instead.");
    if (!link) return fail("Could not create the invitation link. Please try again.");
    setupLink = link;
    const info = { name: fullName, kind, loginUrl, setupLink, code: who.code };
    emailed = await sendMail(email, ACCESS_SUBJECT, accessMessage(info), accessEmailHtml(info));
    if (!emailed) note = " The email could not be sent (check SMTP_USER / SMTP_PASS). Send the message on WhatsApp instead.";
  } else {
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo: setPasswordRedirect() });
    if (error && /already been registered|already exists/i.test(error.message)) return fail("This person has already set up their account. Use Reset password instead.");
    if (!error) {
      emailed = true;
    } else {
      console.error("[invite]", error.code ?? error.name, error.message);
      // Supabase refused to email (limit reached or address not allowed): fall back to a link for WhatsApp.
      const link = await makeLink();
      if (link === "registered") return fail("This person has already set up their account. Use Reset password instead.");
      if (!link) return fail("Could not send the invitation. Check the email settings in Supabase.");
      setupLink = link;
      note = /rate limit/i.test(error.message)
        ? " Supabase's email limit was reached, so no email went out. Send the message on WhatsApp or by email below."
        : " Supabase could not send the email. Send the message on WhatsApp or by email below.";
    }
  }

  const text = accessMessage({ name: fullName, kind, loginUrl, setupLink, code: who.code });
  const access: AccessShare = {
    text, setupLink, emailed, email, name: fullName, phone: who.phone ?? null,
    whatsappUrl: whatsappUrl(who.phone, text), mailtoUrl: mailtoUrl(email, ACCESS_SUBJECT, text),
  };
  await supabase.rpc("log_action", { p_action: "invite", p_entity: "auth_user", p_entity_id: email, p_details: { emailed, link: Boolean(setupLink) } });
  return ok(emailed ? `Access email sent to ${email}.${note}` : `Access link created for ${email}.${note}`, { access });
}

/**
 * Creates a working login right away: a confirmed Supabase Auth account with a random temporary
 * password, so the person can sign in at once with their username (or email / ID). If an account was
 * already created by an invitation that was never opened, that account gets the password instead (and
 * is confirmed), so it no longer waits for the email link. The person sets their own password at first
 * sign-in. The password is returned once for the admin to hand over; it is never stored or logged.
 * Callers must have run requireRole("admin") and must not use this on an account that is already in use,
 * unless the admin chose the password themselves (opts.password, from "Set username & password").
 * opts.username must already be validated and checked as free by the caller.
 */
export async function createLoginNow(email: string, fullName: string, who: Who = {},
  opts: { password?: string; username?: string; mustChange?: boolean } = {}): Promise<ActionResult> {
  if (!hasServiceRoleKey()) return fail("Creating logins needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const limited = await overLinkLimit();
  if (limited) return limited;
  const admin = createAdminClient();
  const e = email.trim().toLowerCase();
  const password = opts.password ?? generatePassword();
  const mustChange = opts.mustChange ?? true;

  let userId: string | null = null;
  const { data: created, error } = await admin.auth.admin.createUser({ email: e, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (created?.user) {
    userId = created.user.id;
  } else if (error && /already been registered|already exists/i.test(error.message)) {
    // Invited earlier (account exists, link never opened): give that account the password now.
    const { data: profile } = await admin.from("profiles").select("id, role").eq("email", e).maybeSingle();
    if (!profile) return fail("An account exists for this email but could not be found. Please contact support.");
    if (profile.role === "admin") return fail("This email belongs to an admin account. Admin passwords cannot be set here.");
    // The account must be the same kind of person (a mentor record must not take over a student's login).
    const expected = who.kind === "mentor" ? "trainer" : who.kind === "student" ? "student" : null;
    if (expected && profile.role !== expected) {
      return fail(`This email already has a ${profile.role === "trainer" ? "mentor" : profile.role} account. Use a different email for this ${who.kind}.`);
    }
    // Automatic logins never replace the password of an account someone already uses (they get a reset link).
    if (!opts.password) {
      const { data: existing } = await admin.auth.admin.getUserById(profile.id);
      if (existing?.user?.last_sign_in_at) return fail("This person already uses their account. Send a password reset link instead.");
    }
    const { error: upErr } = await admin.auth.admin.updateUserById(profile.id, { password, email_confirm: true });
    if (upErr) {
      console.error("[login now] update", upErr.code ?? upErr.name);
      return fail("Could not set the password on the existing account. Please try again.");
    }
    // A new password from the admin also lifts a "too many wrong passwords" pause (see login-lock.ts).
    await logSecurityEvent("password_changed", { profileId: profile.id, details: { by: "admin" } });
    userId = profile.id;
  } else {
    console.error("[login now] create", error?.code ?? error?.name);
    return fail("Could not create the login. Please try again.");
  }

  // Temporary password: they choose their own at first sign-in (unless the admin chose it and said not to).
  const { error: profErr } = await admin.from("profiles")
    .update(opts.username ? { must_change_password: mustChange, username: opts.username } : { must_change_password: mustChange }).eq("id", userId);
  if (profErr?.code === "23505") return fail(`The password is set, but the username "${opts.username}" was just taken. Choose another username.`, { username: ["Already taken"] });
  if (profErr) console.error("[login now] profile", profErr.code);
  // Make sure the record is linked.
  if (who.kind === "student") await admin.from("students").update({ profile_id: userId }).eq("email", e).is("profile_id", null);
  if (who.kind === "mentor") await admin.from("trainers").update({ profile_id: userId }).eq("email", e).is("profile_id", null);
  const { data: p } = await admin.from("profiles").select("username").eq("id", userId).maybeSingle();
  const username = p?.username ?? null;

  const kind = who.kind ?? "student";
  const loginUrl = `${env.siteUrl}/login`;
  const text = accessMessage({ name: fullName, kind, loginUrl, code: who.code, username: username ?? e, password, mustChange });
  const access: AccessShare = {
    text, setupLink: null, emailed: false, email: e, name: fullName, phone: who.phone ?? null,
    whatsappUrl: whatsappUrl(who.phone, text), mailtoUrl: mailtoUrl(e, ACCESS_SUBJECT, text),
    username: username ?? e, password, code: who.code ?? null,
  };
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "credentials_generated", p_entity: "auth_user", p_entity_id: userId, p_details: { kind, code: who.code ?? null, chosen_by_admin: Boolean(opts.password) } });
  return ok(`Login ${opts.password ? "saved" : "created"} for ${fullName}. Username: ${username ?? e}.`, { access });
}

/**
 * Access for an account that already exists (e.g. created in the Supabase dashboard, or a student
 * account that is being turned into an admin or mentor). Not accepted yet: a fresh invitation.
 * Already set up: a one-time set-password (recovery) link, emailed when possible, plus the WhatsApp
 * message. The password itself is never seen by the admin.
 */
export async function accessForExistingAccount(profileId: string, email: string, fullName: string, who: Who = {}): Promise<ActionResult> {
  const admin = createAdminClient();
  const { data: u } = await admin.auth.admin.getUserById(profileId);
  const accepted = Boolean(u.user?.email_confirmed_at || u.user?.last_sign_in_at);
  if (!accepted) return sendInvite(email, fullName, who);
  const limited = await overLinkLimit();
  if (limited) return limited;
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: setPasswordRedirect() } });
  const setupLink = portalLink(data?.properties);
  if (error || !setupLink) {
    console.error("[existing access]", error?.code ?? error?.name);
    return fail("Could not create the set-password link. Please try again.");
  }
  const kind = who.kind ?? "mentor";
  const loginUrl = `${env.siteUrl}/login`;
  const info = { name: fullName, kind, loginUrl, setupLink, code: who.code };
  const emailed = isMailerConfigured() ? await sendMail(email, ACCESS_SUBJECT, accessMessage(info), accessEmailHtml(info)) : false;
  const text = accessMessage(info);
  const access: AccessShare = {
    text, setupLink, emailed, email, name: fullName, phone: who.phone ?? null,
    whatsappUrl: whatsappUrl(who.phone, text), mailtoUrl: mailtoUrl(email, ACCESS_SUBJECT, text),
  };
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "setup_link", p_entity: "auth_user", p_entity_id: email, p_details: { kind, existing: true } });
  return ok(emailed ? `Access email sent to ${email}.` : `Set-password link created for ${email}. Send it on WhatsApp or by email below.`, { access });
}

export type ExistingAccount =
  | { kind: "none" }
  /** A student record already uses this email. */
  | { kind: "student_record"; studentId: string; code: string }
  /** A trainer / mentor record or a staff portal account uses this email. */
  | { kind: "staff"; label: string }
  /** A student portal account exists (e.g. created earlier) but no student record is linked to it yet. */
  | { kind: "unlinked_student_account"; profileId: string };

/**
 * Looks for anything that already uses this email, so an admission never creates a second account
 * for the same person. Reads with the admin's own session (RLS lets admins read every profile).
 * Callers must have run requireRole("admin").
 */
export async function findExistingAccount(email: string): Promise<ExistingAccount> {
  const e = email.trim().toLowerCase();
  const supabase = await createClient();
  const [{ data: student }, { data: trainer }, { data: profile }] = await Promise.all([
    supabase.from("students").select("id, student_code").eq("email", e).maybeSingle(),
    supabase.from("trainers").select("id, trainer_code").eq("email", e).maybeSingle(),
    supabase.from("profiles").select("id, role").eq("email", e).maybeSingle(),
  ]);
  if (student) return { kind: "student_record", studentId: student.id, code: student.student_code ?? "no ID" };
  if (trainer) return { kind: "staff", label: `a mentor (${trainer.trainer_code})` };
  if (profile && profile.role !== "student") return { kind: "staff", label: profile.role === "admin" ? "an admin account" : `a ${profile.role} account` };
  if (profile) {
    // A student account that is already linked to another student record (whose email was changed later)
    const { data: linked } = await supabase.from("students").select("id, student_code").eq("profile_id", profile.id).maybeSingle();
    if (linked) return { kind: "student_record", studentId: linked.id, code: linked.student_code ?? "no ID" };
    return { kind: "unlinked_student_account", profileId: profile.id };
  }
  return { kind: "none" };
}

/** Message for a new trainer / mentor whose email is already used by someone, or "" when it is free. */
export function staffEmailMessage(e: ExistingAccount): string {
  if (e.kind === "student_record") return `This email belongs to student ${e.code}. Use a different email for the mentor account.`;
  if (e.kind === "unlinked_student_account") return "This email already has a student portal account. Use a different email for the mentor account.";
  if (e.kind === "staff") return `This email already belongs to ${e.label}.`;
  return "";
}

/**
 * Emails a password reset link. With the portal's own SMTP the link is the portal's own
 * (portalLink), so it works whatever the Supabase URL settings are; otherwise Supabase sends its
 * reset email. Returns Supabase's error, if any, so callers can report rate limits. Callers decide
 * who may trigger it (the person themselves, or an admin).
 */
export async function sendResetEmail(email: string): Promise<{ error: { status?: number; code?: string; name: string; message: string } | null }> {
  if (isMailerConfigured() && hasServiceRoleKey()) {
    const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: setPasswordRedirect() } });
    const link = portalLink(data?.properties);
    // Unknown email: nothing to send, and no error (the caller must not reveal whether the account exists).
    if (error || !link) return { error: error && error.status !== 404 && !/not.?found/i.test(error.message) ? error : null };
    const text = `Namaste,\n\nAapke Briwon Academy portal account ka password badalne ke liye yeh link kholiye (sirf ek baar chalega):\n${link}\n\nAgar aapne yeh request nahi ki, to is email ko ignore kar dijiye. Aapka purana password chalta rahega.\n\nBriwon Academy`;
    const sent = await sendMail(email, "Briwon Academy portal: password reset", text);
    return { error: sent ? null : { name: "MailError", message: "Could not send the email" } };
  }
  const { error } = await createEmailLinkClient().auth.resetPasswordForEmail(email, { redirectTo: setPasswordRedirect() });
  return { error };
}
