"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { createLoginNow, findExistingAccount, sendInvite, staffEmailMessage, type ExistingAccount } from "@/lib/invites";
import { admissionSchema, settingsSchema, studentUpdateSchema, trainerSchema } from "@/lib/validation";
import { takeFile } from "@/lib/storage";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";
import { clearSettingsCache } from "@/lib/queries";

type Prev = ActionResult | null;
const id = z.object({ id: z.guid() });

export async function runDailyAlerts(): Promise<ActionResult> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_daily_alerts");
  if (error) return dbError(error);
  const r = data as Record<string, number>;
  // Points: finalise classes that ended over a day ago and apply "missed assignment" penalties (both idempotent)
  const { data: pts, error: ptsError } = await supabase.rpc("run_points_jobs");
  if (ptsError) return dbError(ptsError);
  const p = pts as Record<string, number>;
  return ok(`Sent ${r.attendance_warnings} attendance warning(s), ${r.deadline_reminders} deadline reminder(s) and ${r.low_performance} low-performance alert(s). Points: ${p.sessions_finalized} class(es) finalised.`);
}

// ---------- Invitations ----------
/** Student invitations are sent from Share access (users.ts), which also handles resends and resets. */

export async function inviteTrainer(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(id, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data: t } = await supabase.from("trainers").select("email, full_name, profile_id, phone, trainer_code").eq("id", parsed.data.id).single();
  if (!t) return fail("Trainer not found.");
  if (t.profile_id) return fail("This trainer already has an account.");
  return sendInvite(t.email, t.full_name, { kind: "mentor", code: t.trainer_code, phone: t.phone });
}

// ---------- Admission ----------
export async function admitStudent(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(admissionSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();

  // Never create a second record or account for the same email.
  const existing = await findExistingAccount(v.email);
  const blocked = existingAccountMessage(existing);
  if (blocked) return fail(blocked, { email: [blocked] });

  const { data, error } = await supabase.rpc("admit_student", {
    p_full_name: v.full_name, p_email: v.email, p_phone: v.phone, p_course: v.course_id, p_batch: v.batch_id,
    p_admission_date: v.admission_date, p_address: v.address ?? "", p_emergency_name: v.emergency_contact_name,
    p_emergency_phone: v.emergency_contact_phone, p_fee_amount: v.fee_amount, p_fee_due: v.fee_due ?? undefined,
    p_status: v.status, p_date_of_birth: v.date_of_birth ?? undefined, p_student_id: v.student_id,
  });
  if (error) {
    // Documents the browser already uploaded into this (unused) student folder are removed again.
    const { data: orphans } = await supabase.storage.from("student-files").list(`${v.student_id}/documents`);
    if (orphans?.length) await supabase.storage.from("student-files").remove(orphans.map((o) => `${v.student_id}/documents/${o.name}`));
    return dbError(error);
  }
  const result = data as { student_id: string; student_code: string };

  // Admission from an enquiry: mark the lead as converted and link it to the new student.
  if (v.lead_id) {
    await supabase.from("leads").update({ status: "converted", student_id: result.student_id, converted_at: new Date().toISOString(), next_follow_up: null })
      .eq("id", v.lead_id).neq("status", "converted");
  }

  // Optional documents uploaded with the admission form
  const docs: [string, string][] = [["doc_id_proof", "id_proof"], ["doc_photo", "photo"], ["doc_education", "education"], ["doc_admission_form", "admission_form"]];
  const { data: me } = await supabase.auth.getUser();
  const uploadErrors: string[] = [];
  for (const [field, type] of docs) {
    const up = await takeFile(supabase, formData, field, "student-files", `${result.student_id}/documents`, type === "photo" ? ["png", "jpg", "webp"] : undefined);
    if (!up) continue;
    if ("error" in up) { uploadErrors.push(`${type}: ${up.error}`); continue; }
    await supabase.from("student_documents").insert({
      student_id: result.student_id, doc_type: type, file_path: up.file.path, file_name: up.file.name, mime_type: up.file.type, size_bytes: up.file.size, uploaded_by: me.user!.id,
    });
    if (type === "photo") await supabase.from("students").update({ photo_path: up.file.path }).eq("id", result.student_id);
  }

  let inviteMsg = "";
  let access: unknown;
  if (existing.kind === "unlinked_student_account") {
    // The person already has a student portal account (no record was linked to it yet): link it
    // instead of inviting, which would fail or create confusion. Their password is unchanged.
    const { error: linkError } = await supabase.from("students").update({ profile_id: existing.profileId }).eq("id", result.student_id);
    inviteMsg = linkError
      ? " An account already exists for this email but could not be linked. Please contact support."
      : " This email already had a portal account, so it was linked to the new record (no invitation sent). Use Share access on their profile to send an invitation or a password reset link.";
  } else if (v.login_mode === "credentials") {
    // Working login right away: username + temporary password for the admin to hand over.
    const login = await createLoginNow(v.email, v.full_name, { kind: "student", code: result.student_code, phone: v.phone });
    inviteMsg = login.ok ? ` ${login.message}` : ` Login not created: ${login.message} Use Login & access in User management.`;
    if (login.ok) access = login.data?.access;
  } else if (v.login_mode === "invite" || (!v.login_mode && v.send_invite === "on")) {
    const inv = await sendInvite(v.email, v.full_name, { kind: "student", code: result.student_code, phone: v.phone });
    inviteMsg = inv.ok ? ` ${inv.message}` : ` Invite not sent: ${inv.message}`;
    if (inv.ok) {
      access = inv.data?.access;
      await supabase.from("students").update({ invited_at: new Date().toISOString() }).eq("id", result.student_id);
    }
  }
  return ok(`Admitted ${v.full_name} as ${result.student_code}.${inviteMsg}${uploadErrors.length ? ` Some documents failed: ${uploadErrors.join("; ")}` : ""}`, { studentId: result.student_id, access });
}

/** Message shown when an email cannot be used for a new admission, or null when it can. */
function existingAccountMessage(e: ExistingAccount): string | null {
  if (e.kind === "student_record") return `A student with this email already exists (${e.code}). Open their profile instead of admitting again.`;
  if (e.kind === "staff") return `This email already belongs to ${e.label}. Use the student's own email address.`;
  return null;
}

/** Live check for the admission form's email field. Admin only; reveals nothing to anyone else. */
export async function checkAdmissionEmail(email: string): Promise<{ status: "ok" | "blocked" | "link"; message: string; studentId?: string }> {
  await requireRole("admin");
  const parsed = z.email().safeParse(email.trim().toLowerCase());
  if (!parsed.success) return { status: "ok", message: "" };
  const existing = await findExistingAccount(parsed.data);
  const blocked = existingAccountMessage(existing);
  if (blocked) return { status: "blocked", message: blocked, studentId: existing.kind === "student_record" ? existing.studentId : undefined };
  if (existing.kind === "unlinked_student_account") {
    return { status: "link", message: "A portal account already exists for this email. It will be linked to this student instead of sending a new invitation." };
  }
  return { status: "ok", message: "No existing account. A new one will be created with the invitation." };
}

export async function updateStudent(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(studentUpdateSchema, formData);
  if (parsed.error) return parsed.error;
  const { id: sid, ...v } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("students").update({ ...v, date_of_birth: v.date_of_birth ?? null }).eq("id", sid);
  if (error) return dbError(error);
  // (experiment) no revalidate
  return ok("Student details saved.");
}

export async function setStudentArchived(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), archive: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const archive = parsed.data.archive === "true";
  const { error } = await supabase.from("students").update({ archived_at: archive ? new Date().toISOString() : null, ...(archive ? { status: "inactive" } : {}) }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  // Archiving set the status to inactive; restoring brings the student back as active.
  if (!archive) await supabase.from("students").update({ status: "active" }).eq("id", parsed.data.id).eq("status", "inactive");
  return ok(archive ? "Student archived. All academic and financial history is kept." : "Student restored.");
}

export async function setAccountActive(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(z.object({ profile_id: z.guid(), active: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  if (parsed.data.profile_id === me.id) return fail("You cannot deactivate your own account.");
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ is_active: parsed.data.active === "true" }).eq("id", parsed.data.profile_id);
  if (error) return dbError(error);
  return ok(parsed.data.active === "true" ? "Portal access enabled." : "Portal access disabled.");
}

export async function uploadStudentDocument(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "student");
  const parsed = parseForm(z.object({ student_id: z.guid(), doc_type: z.enum(["id_proof", "address_proof", "photo", "education", "admission_form", "other"]) }), formData);
  if (parsed.error) return parsed.error;
  if (user.role === "student" && user.studentId !== parsed.data.student_id) return fail("Not allowed.");
  const supabase = await createClient();
  const up = await takeFile(supabase, formData, "file", "student-files", `${parsed.data.student_id}/documents`, ["pdf", "png", "jpg", "webp"]);
  if (!up) return fail("Choose a file to upload.", { file: ["Required"] });
  if ("error" in up) return fail(up.error, { file: [up.error] });
  const { error } = await supabase.from("student_documents").insert({
    student_id: parsed.data.student_id, doc_type: parsed.data.doc_type, file_path: up.file.path, file_name: up.file.name,
    mime_type: up.file.type, size_bytes: up.file.size, uploaded_by: user.id,
  });
  if (error) return dbError(error);
  return ok("Document uploaded.");
}

export async function verifyDocument(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(id, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("student_documents").update({ verified: true }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok("Document marked as verified.");
}

// ---------- Trainers ----------
export async function saveTrainer(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(trainerSchema, formData);
  if (parsed.error) return parsed.error;
  const { id: tid, ...v } = parsed.data;
  const supabase = await createClient();
  if (!tid) {
    const existing = await findExistingAccount(v.email);
    if (existing.kind !== "none") return fail(staffEmailMessage(existing), { email: ["Already in use"] });
  }
  const { error } = tid ? await supabase.from("trainers").update(v).eq("id", tid) : await supabase.from("trainers").insert(v);
  if (error) return dbError(error);
  return ok(tid ? "Trainer updated." : `Trainer ${v.full_name} added. Send an invitation so they can sign in.`);
}

// ---------- Settings ----------
export async function saveSettings(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(settingsSchema, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("academy_settings").update({
    ...parsed.data, support_email: parsed.data.support_email ?? null,
    campus_latitude: parsed.data.campus_latitude ?? null, campus_longitude: parsed.data.campus_longitude ?? null,
  }).eq("id", 1);
  if (error) return dbError(error);
  clearSettingsCache();
  return ok("Settings saved. The previous version was kept in the policy history.");
}

// ---------- Two-step sign-in ----------
/** Removes a user's authenticator (lost phone). They sign in with their password again and can set up a new one. */
export async function resetTwoStep(_: Prev, formData: FormData): Promise<ActionResult> {
  const me = await requireRole("admin");
  const parsed = parseForm(z.object({ email: z.email(), reason: z.string().trim().min(5, "Give a reason") }), formData);
  if (parsed.error) return parsed.error;
  if (!hasServiceRoleKey()) return fail("This needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("id, email").ilike("email", parsed.data.email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
  if (!p) return fail("No portal account uses that email.", { email: ["No portal account uses that email."] });
  if (p.id === me.id) return fail("You cannot remove your own two-step sign-in here. Use the Account page.");
  const admin = createAdminClient();
  const { data: list, error } = await admin.auth.admin.mfa.listFactors({ userId: p.id });
  if (error) { console.error("[mfa-reset]", error); return fail("Could not read this account's sign-in settings."); }
  const factors = list?.factors ?? [];
  if (!factors.length) return fail("This account does not use two-step sign-in.");
  for (const f of factors) {
    const { error: delError } = await admin.auth.admin.mfa.deleteFactor({ userId: p.id, id: f.id });
    if (delError) { console.error("[mfa-reset]", delError); return fail("Could not remove the authenticator."); }
  }
  await supabase.rpc("log_action", { p_action: "mfa_reset", p_entity: "auth_user", p_entity_id: p.id, p_details: { email: p.email, reason: parsed.data.reason } });
  return ok(`Two-step sign-in removed for ${p.email}. They should set it up again from their Account page.`);
}
