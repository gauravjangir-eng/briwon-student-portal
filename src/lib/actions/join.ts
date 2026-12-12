"use server";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { clientIpFromHeaders } from "@/lib/network";
import { createLoginNow, findExistingAccount, overLinkLimit, staffEmailMessage } from "@/lib/invites";
import { ACCESS_SUBJECT, accessMessage, mailtoUrl, whatsappUrl } from "@/lib/access-message";
import { approveJoinSchema, joinRequestSchema, rejectJoinSchema } from "@/lib/validation";
import { todayInAcademy } from "@/lib/utils";
import { admitStudent } from "./admin";
import { createMentor } from "./users";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

// Limits for the public /join form, which anyone with the link can open.
const PER_IP = { max: 5, minutes: 60 };
const ALL_PER_HOUR = 60;
const ROLE_LABEL = { student: "Student", mentor: "Mentor", admin: "Admin" } as const;
const JOIN_RECEIVED = "Request received! The Briwon team will check it and send you your username and password. Already have a login? Sign in, or use Forgot password.";

/**
 * Public form behind the shareable /join link: the person asks for access as a student, mentor or
 * admin. Nothing is created here: the request waits in Admin → User management → Join requests until
 * an admin approves it, picks the role and sets the password. Runs with the service role after a
 * honeypot, an IP rate limit and an overall hourly limit.
 */
export async function submitJoinRequest(_: Prev, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(joinRequestSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (!hasServiceRoleKey()) return fail("The form is not available right now. Please contact Briwon Academy.");
  const supabase = createAdminClient();

  const ip = clientIpFromHeaders(await headers()) ?? "unknown";
  const ipHash = createHash("sha256").update(`briwon-join:${ip}`).digest("hex");
  const since = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const [{ count: byIp, error: tableErr }, { count: all }] = await Promise.all([
    supabase.from("access_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since(PER_IP.minutes)),
    supabase.from("access_requests").select("id", { count: "exact", head: true }).gte("created_at", since(60)),
  ]);
  if (tableErr) {
    console.error("[join] table", tableErr.code);
    return fail("The form is not available right now. Please contact Briwon Academy.");
  }
  if ((byIp ?? 0) >= PER_IP.max || (all ?? 0) >= ALL_PER_HOUR) return fail("Too many requests were sent just now. Please wait a while and try again.");

  // Someone who already has a login is told to sign in instead (without saying whose account it is).
  const { data: profile } = await supabase.from("profiles").select("id").eq("email", v.email).maybeSingle();
  // Same answer whether or not the email has a login, so the form cannot be used to find out who
  // is on the portal. Nothing is stored for an email that already has a login.
  if (profile) return ok(JOIN_RECEIVED);

  let courseId: string | null = null;
  if (v.course_id) {
    const { data: course } = await supabase.from("courses").select("id").eq("id", v.course_id).eq("status", "active").maybeSingle();
    courseId = course?.id ?? null;
  }

  const { error } = await supabase.from("access_requests").insert({
    full_name: v.full_name, email: v.email, phone: v.phone, requested_role: v.requested_role,
    course_id: courseId, message: v.message ?? null, ip_hash: ipHash,
  });
  if (error?.code === "23505") return ok(JOIN_RECEIVED);
  if (error) return dbError(error);

  // Tell the admins (best effort).
  const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin").eq("is_active", true);
  if (admins?.length) {
    await supabase.from("notifications").insert(admins.map((a) => ({
      recipient_id: a.id, type: "join_request", title: `New ${ROLE_LABEL[v.requested_role].toLowerCase()} access request`,
      body: `${v.full_name} asked to join as ${ROLE_LABEL[v.requested_role]}. Approve and set the password in Join requests.`,
      link: "/admin/users/requests",
    })));
  }
  return ok(JOIN_RECEIVED);
}

/**
 * Admin → Join requests → Approve. Creates the record (student: Student ID + batch; mentor: Mentor ID)
 * and a login that works at once with the password the admin chose or generated, then gives the admin
 * the WhatsApp / email message to send. Only for emails that have no portal account or record yet.
 */
export async function approveJoinRequest(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(approveJoinSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (!hasServiceRoleKey()) return fail("Approving needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: req } = await supabase.from("access_requests").select("id, full_name, email, phone, status").eq("id", v.id).maybeSingle();
  if (!req) return fail("Request not found.");
  if (req.status !== "pending") return fail("This request was already decided.");

  const existing = await findExistingAccount(req.email);
  if (existing.kind !== "none") {
    const who = existing.kind === "student_record" ? `student ${existing.code}` : existing.kind === "staff" ? existing.label : "a student login";
    return fail(`This email already belongs to ${who}. Reject this request and manage that person from User management.`);
  }
  if (v.username) {
    const { data: taken } = await admin.from("profiles").select("id").eq("username", v.username).maybeSingle();
    if (taken) return fail(`The username "${v.username}" is already taken. Choose another, or leave it empty for an automatic one.`, { username: ["Already taken"] });
  }
  const mustChange = v.must_change === "on";
  const loginOpts = { password: v.password, username: v.username, mustChange };

  let result: ActionResult;
  if (v.role === "student") {
    const { data: batch } = await supabase.from("batches").select("course_id").eq("id", v.batch_id!).maybeSingle();
    if (!batch) return fail("Batch not found.", { batch_id: ["Choose a batch"] });
    const fd = new FormData();
    const fields: Record<string, string> = {
      full_name: req.full_name, email: req.email, phone: req.phone, course_id: batch.course_id, batch_id: v.batch_id!,
      admission_date: todayInAcademy(), emergency_contact_name: "Not given yet", emergency_contact_phone: req.phone,
      fee_amount: "0", status: "active", login_mode: "later", student_id: crypto.randomUUID(),
    };
    for (const [k, val] of Object.entries(fields)) fd.set(k, val);
    const admitted = await admitStudent(null, fd);
    if (!admitted.ok) return admitted;
    const { data: st } = await admin.from("students").select("student_code").eq("email", req.email).maybeSingle();
    result = await createLoginNow(req.email, req.full_name, { kind: "student", code: st?.student_code, phone: req.phone }, loginOpts);
  } else if (v.role === "mentor") {
    const fd = new FormData();
    fd.set("full_name", req.full_name); fd.set("email", req.email); fd.set("phone", req.phone); fd.set("send_invite", "");
    const created = await createMentor(null, fd);
    if (!created.ok) return created;
    const { data: t } = await admin.from("trainers").select("trainer_code").eq("email", req.email).maybeSingle();
    result = await createLoginNow(req.email, req.full_name, { kind: "mentor", code: t?.trainer_code, phone: req.phone }, loginOpts);
  } else {
    result = await createAdminLogin(req.email, req.full_name, req.phone, loginOpts);
  }
  // Student / mentor record exists now even when the login failed: close the request, point to Login & access.
  if (!result.ok && v.role === "admin") return result;

  const { data: profile } = await admin.from("profiles").select("id").eq("email", req.email).maybeSingle();
  await supabase.from("access_requests").update({
    status: "approved", approved_role: v.role, profile_id: profile?.id ?? null, decided_by: me.id, decided_at: new Date().toISOString(),
  }).eq("id", req.id);
  await supabase.rpc("log_action", { p_action: "join_request_approved", p_entity: "access_request", p_entity_id: req.id, p_details: { role: v.role } });
  if (!result.ok) return fail(`The ${v.role} record was created, but the login was not: ${result.message} Open User management → ${v.role === "student" ? "Students" : "Mentors"} → Login & access to set it.`);
  return ok(`Approved as ${ROLE_LABEL[v.role]}. ${result.message ?? ""} Send the login on WhatsApp below.`, result.data);
}

/** A new admin login with the password the admin chose. Never changes an existing account. */
async function createAdminLogin(email: string, fullName: string, phone: string, opts: { password: string; username?: string; mustChange: boolean }): Promise<ActionResult> {
  const limited = await overLinkLimit();
  if (limited) return limited;
  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password: opts.password, email_confirm: true, user_metadata: { full_name: fullName }, app_metadata: { role: "admin" },
  });
  if (error || !created.user) {
    console.error("[join admin]", error?.code ?? error?.name);
    return fail(/already/i.test(error?.message ?? "") ? staffEmailMessage({ kind: "staff", label: "an existing account" }) : "Could not create the admin login. Please try again.");
  }
  const id = created.user.id;
  const { error: roleErr } = await admin.from("profiles")
    .update({ role: "admin", full_name: fullName, must_change_password: opts.mustChange, ...(opts.username ? { username: opts.username } : {}) }).eq("id", id);
  if (roleErr) {
    console.error("[join admin] role", roleErr.code);
    return fail("The login was created, but the admin role could not be set. Open User management → Admins and try again.");
  }
  const { data: p } = await admin.from("profiles").select("username").eq("id", id).maybeSingle();
  const username = p?.username ?? email;
  const text = accessMessage({ name: fullName, kind: "admin", loginUrl: `${env.siteUrl}/login`, username, password: opts.password, mustChange: opts.mustChange });
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "credentials_generated", p_entity: "auth_user", p_entity_id: id, p_details: { kind: "admin", chosen_by_admin: true } });
  return ok(`Admin login created. Username: ${username}.`, {
    access: { text, setupLink: null, emailed: false, email, name: fullName, phone, whatsappUrl: whatsappUrl(phone, text), mailtoUrl: mailtoUrl(email, ACCESS_SUBJECT, text), username, password: opts.password, code: null },
  });
}

export async function rejectJoinRequest(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(rejectJoinSchema, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.from("access_requests")
    .update({ status: "rejected", decided_by: me.id, decided_at: new Date().toISOString(), decision_note: parsed.data.reason ?? null })
    .eq("id", parsed.data.id).eq("status", "pending").select("id").maybeSingle();
  if (error) return dbError(error);
  if (!data) return fail("This request was already decided.");
  return ok("Request rejected. No account was created.");
}
