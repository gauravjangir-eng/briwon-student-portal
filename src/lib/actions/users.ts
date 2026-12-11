"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { accessForExistingAccount, createLoginNow, findExistingAccount, overLinkLimit, portalLink, sendInvite, sendResetEmail, setPasswordRedirect, staffEmailMessage } from "@/lib/invites";
import { accountTargetSchema, inviteUserSchema, manualLoginSchema, mentorSchema } from "@/lib/validation";
import { admitStudent } from "./admin";
import { todayInAcademy } from "@/lib/utils";
import { BULK_MAX, parseStudentList } from "@/lib/bulk-students";
import { generatePassword } from "@/lib/generated-password";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;
type Target = z.infer<typeof accountTargetSchema>;

/**
 * Account actions for Admin → User management. Every action checks the admin role on the server first;
 * the database (RLS + guards) checks it again. Admins never see or store a password: people activate
 * their own account from the invitation link (the portal can make a password for them and shows it to
 * them only), or choose their own.
 */

async function loadRecord(t: Target) {
  const supabase = await createClient();
  if (t.kind === "student") {
    const { data } = await supabase.from("students").select("id, full_name, email, phone, profile_id, code:student_code").eq("id", t.id).maybeSingle();
    return data;
  }
  const { data } = await supabase.from("trainers").select("id, full_name, email, phone, profile_id, code:trainer_code").eq("id", t.id).maybeSingle();
  return data;
}

/** True when the person has accepted their invitation (confirmed email or signed in). */
async function hasAccepted(profileId: string): Promise<boolean | null> {
  const { data, error } = await createAdminClient().auth.admin.getUserById(profileId);
  if (error || !data.user) return null;
  return Boolean(data.user.email_confirmed_at || data.user.last_sign_in_at);
}

export async function createMentor(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(mentorSchema, formData);
  if (parsed.error) return parsed.error;
  const { batch_ids, send_invite, ...v } = parsed.data;
  const supabase = await createClient();

  // Checks student and mentor records and every portal account (admins included), so no duplicate is created.
  const existing = await findExistingAccount(v.email);
  if (existing.kind !== "none") return fail(staffEmailMessage(existing), { email: ["Already in use"] });

  const { data: mentor, error } = await supabase.from("trainers").insert({ ...v, status: "active" }).select("id, trainer_code").single();
  if (error) return dbError(error);

  let batchMsg = "";
  if (batch_ids.length) {
    const { error: bErr } = await supabase.from("batch_trainers").insert(batch_ids.map((batch_id) => ({ batch_id, trainer_id: mentor.id, is_primary: false })));
    batchMsg = bErr ? " Batches could not be assigned; assign them from the Batches page." : ` Assigned to ${batch_ids.length} batch(es).`;
  }

  let inviteMsg = "";
  let access: unknown;
  if (send_invite === "on") {
    const inv = await sendInvite(v.email, v.full_name, { kind: "mentor", code: mentor.trainer_code, phone: v.phone });
    inviteMsg = inv.ok ? ` ${inv.message}` : ` Invite not sent: ${inv.message}`;
    access = inv.data?.access;
  }
  return ok(`Mentor ${v.full_name} created as ${mentor.trainer_code}.${batchMsg}${inviteMsg}`, access ? { access } : undefined);
}

/** First invitation, or a fresh one for someone who has not accepted yet. */
export async function resendInvitation(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(accountTargetSchema, formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const r = await loadRecord(parsed.data);
  if (!r) return fail("User not found.");
  if (r.profile_id && (await hasAccepted(r.profile_id))) return fail("This person has already set up their account. Use Reset password instead.");
  const res = await sendInvite(r.email, r.full_name, { kind: parsed.data.kind, code: r.code, phone: r.phone });
  if (res.ok && parsed.data.kind === "student") {
    const supabase = await createClient();
    await supabase.from("students").update({ invited_at: new Date().toISOString() }).eq("id", r.id);
  }
  return res;
}

/** Emails a password reset link (Supabase Auth). Only for people who have already accepted their invitation. */
export async function sendPasswordReset(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(accountTargetSchema, formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const r = await loadRecord(parsed.data);
  if (!r) return fail("User not found.");
  if (!r.profile_id) return fail("This person has no portal account yet. Send an invitation first.");
  const accepted = await hasAccepted(r.profile_id);
  if (accepted === null) return fail("Could not read this account.");
  if (!accepted) return fail("This person has not accepted their invitation yet. Use Resend invitation instead.");
  const limited = await overLinkLimit();
  if (limited) return limited;

  // Implicit flow: a PKCE link would only work in the admin's own browser (see email-links.ts).
  const { error } = await sendResetEmail(r.email);
  const supabase = await createClient();
  if (error) {
    if (/rate limit/i.test(error.message)) return fail("Supabase's email limit was reached. Try again in an hour, or set up custom SMTP in Supabase.");
    console.error("[reset]", error);
    return fail("Could not send the reset email.");
  }
  await supabase.rpc("log_action", { p_action: "password_reset_sent", p_entity: "auth_user", p_entity_id: r.profile_id, p_details: { email: r.email } });
  return ok(`Password reset link sent to ${r.email}. The old password keeps working until they set a new one.`);
}

/**
 * One-time password setup link for someone who has not accepted their invitation yet, to share by
 * WhatsApp/SMS when email is slow or limited. Works once and expires (Supabase's email link expiry).
 * Never offered for active accounts, so an admin cannot use it to sign in as an existing user.
 */
export async function createSetupLink(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(accountTargetSchema, formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const r = await loadRecord(parsed.data);
  if (!r) return fail("User not found.");
  if (r.profile_id) {
    const accepted = await hasAccepted(r.profile_id);
    if (accepted === null) return fail("Could not read this account.");
    if (accepted) return fail("This person has already set up their account. Use Reset password instead.");
  }
  const limited = await overLinkLimit();
  if (limited) return limited;

  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "invite", email: r.email, options: { data: { full_name: r.full_name }, redirectTo: setPasswordRedirect() },
  });
  const link = portalLink(data?.properties);
  if (error || !link) {
    console.error("[setup-link]", error);
    return fail("Could not create the setup link.");
  }
  const supabase = await createClient();
  if (parsed.data.kind === "student") await supabase.from("students").update({ invited_at: new Date().toISOString() }).eq("id", r.id);
  await supabase.rpc("log_action", { p_action: "setup_link", p_entity: "auth_user", p_entity_id: r.email, p_details: { kind: parsed.data.kind, code: r.code } });
  return ok("Setup link created. It works once and expires; share it only with this person.", { link });
}

/**
 * "Create username & password" in Login & access: a working login right now for someone who has not
 * started using their account (no account yet, or an invitation that was never opened). The temporary
 * password is shown to the admin once; the person sets their own at first sign-in. Never offered for
 * accounts already in use, so an admin cannot take over an active account (those get a reset link).
 */
export async function generateLogin(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(accountTargetSchema, formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const r = await loadRecord(parsed.data);
  if (!r) return fail("User not found.");
  if (r.profile_id) {
    const { data, error } = await createAdminClient().auth.admin.getUserById(r.profile_id);
    if (error || !data.user) return fail("Could not read this account.");
    if (data.user.last_sign_in_at) return fail("This person already uses their account. Send a password reset link instead.");
    const { data: prof } = await createAdminClient().from("profiles").select("is_active").eq("id", r.profile_id).maybeSingle();
    if (prof && !prof.is_active) return fail("This account is deactivated. Activate it first.");
  }
  return createLoginNow(r.email, r.full_name, { kind: parsed.data.kind, code: r.code, phone: r.phone });
}

/**
 * "Set username & password" in Login & access: the admin chooses both. Works for a new login, an
 * invitation that was never opened, or an existing account (then it replaces their password). Students
 * and mentors only; never admins. Optionally the person must choose a new password at first sign-in.
 */
export async function setLoginManually(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(manualLoginSchema, formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const v = parsed.data;
  const r = await loadRecord({ kind: v.kind, id: v.id });
  if (!r) return fail("User not found.");
  const admin = createAdminClient();
  if (r.profile_id) {
    const { data: prof } = await admin.from("profiles").select("is_active, role").eq("id", r.profile_id).maybeSingle();
    if (prof && !prof.is_active) return fail("This account is deactivated. Activate it first.");
    if (prof?.role === "admin") return fail("Admin passwords cannot be set here.");
  }
  // Username must be free (the database's unique index checks again).
  const { data: taken } = await admin.from("profiles").select("id").eq("username", v.username).maybeSingle();
  if (taken && taken.id !== r.profile_id) return fail(`The username "${v.username}" is already taken. Choose another.`, { username: ["Already taken"] });
  return createLoginNow(r.email, r.full_name, { kind: v.kind, code: r.code, phone: r.phone },
    { password: v.password, username: v.username, mustChange: v.must_change === "on" });
}

/** Switches portal access on or off. Records are not affected. */
export async function setUserActive(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(z.object({ profile_id: z.guid(), active: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  if (parsed.data.profile_id === me.id) return fail("You cannot deactivate your own account.");
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("role").eq("id", parsed.data.profile_id).maybeSingle();
  if (!p) return fail("Account not found.");
  if (p.role === "admin") return fail("Admin accounts are not managed from this page.");
  const active = parsed.data.active === "true";
  const { error } = await supabase.from("profiles").update({ is_active: active }).eq("id", parsed.data.profile_id);
  if (error) return dbError(error);
  return ok(active ? "Account activated. They can sign in again." : "Account deactivated. They can no longer sign in; their records are kept.");
}

/**
 * Admin → Users → Admins: remove another admin (their account is switched off and they are signed out on
 * their next request) or restore a removed admin. The database refuses removing yourself or the last admin.
 */
export async function setAdminAccess(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(z.object({ profile_id: z.guid(), remove: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  const remove = parsed.data.remove === "true";
  if (remove && parsed.data.profile_id === me.id) return fail("You cannot remove yourself as admin.");
  const supabase = await createClient();
  const { error } = await supabase.rpc(remove ? "remove_admin" : "restore_admin", { p_profile: parsed.data.profile_id });
  if (error) {
    // PGRST202: the database function is not there yet (remove_admin.sql not run, or the API cache is old).
    // Do the same change from the server instead, with the same rules, so it works without any SQL step.
    if (error.code !== "PGRST202") return dbError(error);
    if (!hasServiceRoleKey()) return fail("Removing admins needs SUPABASE_SERVICE_ROLE_KEY on the server.");
    const res = await setAdminAccessOnServer(me.id, parsed.data.profile_id, remove);
    if (!res.ok) return res;
  }
  return ok(remove ? "Admin removed. They are signed out and can no longer open the portal." : "Admin access restored. They can sign in again.");
}

/** Fallback for setAdminAccess when the database functions are missing: same rules, run with the service role. */
async function setAdminAccessOnServer(myId: string, profileId: string, remove: boolean): Promise<ActionResult> {
  const admin = createAdminClient();
  const { data: target, error: readErr } = await admin.from("profiles").select("id, email, full_name, role, is_active").eq("id", profileId).maybeSingle();
  if (readErr) return dbError(readErr);
  if (!target || target.role !== "admin") return fail("This account is not an admin.");
  if (remove) {
    if (profileId === myId) return fail("You cannot remove yourself as admin.");
    if (!target.is_active) return fail("This admin has already been removed.");
    const { count, error: countErr } = await admin.from("profiles").select("id", { count: "exact", head: true })
      .eq("role", "admin").eq("is_active", true).neq("id", profileId);
    if (countErr) return dbError(countErr);
    if (!count) return fail("The last admin cannot be removed.");
  } else if (target.is_active) {
    return fail("This admin already has access.");
  }
  // Only flips the flag when it still has the value we checked (no double removal).
  const { data: changed, error } = await admin.from("profiles").update({ is_active: !remove })
    .eq("id", profileId).eq("role", "admin").eq("is_active", remove).select("id");
  if (error) return dbError(error);
  if (!changed?.length) return fail("This admin was changed by someone else just now. Refresh and try again.");
  await admin.from("audit_logs").insert({
    actor_id: myId, action: remove ? "admin_removed" : "admin_restored", entity: "profile", entity_id: profileId,
    details: { email: target.email, name: target.full_name },
  });
  return ok("");
}

/** Approve (move the account to the new device; the old one is signed out) or reject a device request. */
export async function decideDeviceRequest(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ request_id: z.guid(), approve: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const approve = parsed.data.approve === "true";
  const { error } = await supabase.rpc("decide_device_request", { p_request: parsed.data.request_id, p_approve: approve });
  if (error) return dbError(error);
  return ok(approve ? "Approved. They can sign in on the new device now; the old device is signed out." : "Request rejected. The account stays on its current device.");
}

/** Unbinds an account from its device: the next phone or computer it signs in on becomes its device. */
export async function resetDevice(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ profile_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_account_device", { p_profile: parsed.data.profile_id });
  if (error) return dbError(error);
  return ok("Device reset. The next phone or computer they sign in on becomes their device.");
}

/**
 * Admin → Invite user. One form for all three roles; the person gets the invitation email (plus a
 * WhatsApp message for the admin to send) and activates the account from the link.
 * - Student: creates the student record (ID, enrollment in the chosen batch, fee 0 to fill in later),
 *   or links an existing unlinked student account, through the normal admission path.
 * - Mentor: creates the mentor record (Mentor ID) and invites.
 * - Admin: invites, then gives the new account the admin role. Never changes an existing account.
 */
export async function inviteUser(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(inviteUserSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (!hasServiceRoleKey()) return fail("Invitations need SUPABASE_SERVICE_ROLE_KEY on the server.");

  if (v.role === "mentor") {
    const fd = new FormData();
    fd.set("full_name", v.full_name); fd.set("email", v.email); if (v.phone) fd.set("phone", v.phone);
    fd.set("send_invite", v.login === "invite" ? "on" : "");
    const res = await createMentor(null, fd);
    if (!res.ok || v.login === "invite") return res;
    const supabase = await createClient();
    const { data: t } = await supabase.from("trainers").select("trainer_code").eq("email", v.email).maybeSingle();
    const login = await createLoginNow(v.email, v.full_name, { kind: "mentor", code: t?.trainer_code, phone: v.phone });
    return login.ok ? ok(`${res.message} ${login.message}`, login.data) : ok(`${res.message} Login not created: ${login.message}`);
  }

  if (v.role === "student") {
    const supabase = await createClient();
    const { data: batch } = await supabase.from("batches").select("course_id").eq("id", v.batch_id!).maybeSingle();
    if (!batch) return fail("Batch not found.", { batch_id: ["Choose a batch"] });
    const fd = new FormData();
    const fields: Record<string, string> = {
      full_name: v.full_name, email: v.email, phone: v.phone!, course_id: batch.course_id, batch_id: v.batch_id!,
      admission_date: todayInAcademy(), emergency_contact_name: "Not given yet", emergency_contact_phone: v.phone!,
      fee_amount: "0", status: "active", login_mode: v.login, student_id: crypto.randomUUID(),
    };
    for (const [k, val] of Object.entries(fields)) fd.set(k, val);
    return admitStudent(null, fd);
  }

  // Admin. An existing account with no student record (e.g. one created in the Supabase dashboard)
  // is turned into the admin account instead of being refused; a real student is never changed.
  const existing = await findExistingAccount(v.email);
  if (existing.kind === "student_record") return fail(`This email belongs to student ${existing.code}. Use a different email for the admin account.`, { email: ["Already in use"] });
  if (existing.kind === "staff") return fail(staffEmailMessage(existing), { email: ["Already in use"] });
  const admin = createAdminClient();
  if (existing.kind === "unlinked_student_account") {
    await admin.from("profiles").update({ full_name: v.full_name }).eq("id", existing.profileId).eq("full_name", "");
  }
  const inv = existing.kind === "unlinked_student_account"
    ? await accessForExistingAccount(existing.profileId, v.email, v.full_name, { kind: "admin", phone: v.phone })
    : await sendInvite(v.email, v.full_name, { kind: "admin", phone: v.phone });
  if (!inv.ok) return inv;
  const { data: profile } = await admin.from("profiles").select("id, role").eq("email", v.email).maybeSingle();
  if (!profile) return fail("The invitation was created but the account could not be found. Please try again.");
  const [{ error: metaErr }, { error: roleErr }] = await Promise.all([
    admin.auth.admin.updateUserById(profile.id, { app_metadata: { role: "admin" } }),
    admin.from("profiles").update({ role: "admin" }).eq("id", profile.id),
  ]);
  if (metaErr || roleErr) {
    console.error("[invite admin]", metaErr?.code ?? roleErr?.code);
    return fail("The invitation was sent, but the admin role could not be set. Open User management and try again.");
  }
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "admin_invited", p_entity: "auth_user", p_entity_id: profile.id, p_details: { email: v.email } });
  return ok(`Admin invitation: ${inv.message}`, inv.data);
}

export type BulkResult = {
  line: number; full_name: string; email: string; phone: string;
  status: "created" | "linked" | "invited" | "error";
  code?: string; username?: string | null; password?: string; message?: string;
};

/**
 * Bulk add students to one batch from a pasted list or CSV (one "Name, email, phone" per line, max 50).
 * Each row goes through the normal admission (Student ID, no duplicates). Then, by choice:
 * - "credentials": the portal creates the login at once and returns username + a temporary password
 *   for the admin to hand over (WhatsApp). The student must set their own password at first sign-in.
 * - "invite": the usual invitation email / activation link.
 * An email that already has a portal account is linked, never given a second account or a new password.
 */
export async function bulkAddStudents(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ batch_id: z.guid("Choose a batch"), rows: z.string().min(3, "Paste at least one student"), mode: z.enum(["credentials", "invite"]) }), formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const { rows, errors } = parseStudentList(parsed.data.rows);
  if (!rows.length) return fail(errors.length ? `No student could be read. Line ${errors[0]!.line}: ${errors[0]!.message}.` : "Paste at least one student.", { rows: ["Nothing to add"] });
  if (rows.length > BULK_MAX) return fail(`At most ${BULK_MAX} students at a time. Split the list and add the rest next.`, { rows: [`${rows.length} rows`] });

  const supabase = await createClient();
  const { data: batch } = await supabase.from("batches").select("course_id").eq("id", parsed.data.batch_id).maybeSingle();
  if (!batch) return fail("Batch not found.", { batch_id: ["Choose a batch"] });
  const admin = createAdminClient();
  const results: BulkResult[] = errors.map((e) => ({ line: e.line, full_name: e.text, email: "", phone: "", status: "error", message: e.message }));

  for (const r of rows) {
    const fd = new FormData();
    const fields: Record<string, string> = {
      full_name: r.full_name, email: r.email, phone: r.phone, course_id: batch.course_id, batch_id: parsed.data.batch_id,
      admission_date: todayInAcademy(), emergency_contact_name: "Not given yet", emergency_contact_phone: r.phone,
      fee_amount: "0", status: "active", login_mode: parsed.data.mode === "invite" ? "invite" : "later", student_id: crypto.randomUUID(),
    };
    for (const [k, val] of Object.entries(fields)) fd.set(k, val);
    const res = await admitStudent(null, fd);
    const base = { line: r.line, full_name: r.full_name, email: r.email, phone: r.phone };
    if (!res.ok) { results.push({ ...base, status: "error", message: res.message }); continue; }
    const studentId = (res.data as { studentId?: string } | undefined)?.studentId;
    const { data: st } = await admin.from("students").select("student_code, profile_id").eq("id", studentId ?? "").maybeSingle();
    const code = st?.student_code ?? undefined;
    if (st?.profile_id) { results.push({ ...base, status: "linked", code, message: "Already had a portal account; linked. Their password is unchanged." }); continue; }
    if (parsed.data.mode === "invite") { results.push({ ...base, status: "invited", code, message: (res.message ?? "").replace(/^Admitted [^.]*\.\s*/, "") }); continue; }

    const password = generatePassword();
    const { data: created, error } = await admin.auth.admin.createUser({ email: r.email, password, email_confirm: true, user_metadata: { full_name: r.full_name } });
    if (error || !created.user) {
      console.error("[bulk create]", error?.code ?? error?.name);
      results.push({ ...base, status: "error", code, message: "Student admitted, but the login could not be created. Use Share access on their row." });
      continue;
    }
    // Temporary password: they choose their own at first sign-in.
    await admin.from("profiles").update({ must_change_password: true }).eq("id", created.user.id);
    const { data: profile } = await admin.from("profiles").select("username").eq("id", created.user.id).maybeSingle();
    results.push({ ...base, status: "created", code, username: profile?.username ?? null, password });
  }

  const done = results.filter((x) => x.status !== "error").length;
  await supabase.rpc("log_action", { p_action: "students_bulk_added", p_entity: "batch", p_entity_id: parsed.data.batch_id, p_details: { added: done, failed: results.length - done, mode: parsed.data.mode } });
  results.sort((a, b) => a.line - b.line);
  return ok(`${done} of ${results.length} student(s) added.`, { results });
}
