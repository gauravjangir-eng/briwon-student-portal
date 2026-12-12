"use server";
import { z } from "zod";
import { requireStudent } from "@/lib/auth";
import { cookies, headers } from "next/headers";
import { PUNCH_PROMPT_COOKIE, PUNCH_SKIP_COOKIE } from "@/lib/punch";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { clientIpFromHeaders } from "@/lib/network";
import { onAcademyWifi, WIFI_MESSAGES } from "@/lib/assistant-punch";
import { studentSelfSchema } from "@/lib/validation";
import { takeFile } from "@/lib/storage";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;
const nul = <T,>(v: T | undefined) => (v ?? null) as T;

/**
 * Student check-in. via "assistant": Briwon AI punching in for the student, which is allowed only from
 * the Briwon academy WiFi (checked on the server from the request's IP), whatever the check-in mode.
 */
export async function checkIn(sessionId: string, coords: { lat: number; lng: number; accuracy: number } | null, via?: "assistant"): Promise<ActionResult> {
  const user = await requireStudent();
  if (via === "assistant") {
    const wifi = await onAcademyWifi();
    if (wifi !== "yes") return { ok: false, message: WIFI_MESSAGES[wifi].replace(/\*\*/g, ""), data: { code: "not_on_network" } };
  }
  const parsed = z.object({ sessionId: z.guid(), coords: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100000) }).nullable() })
    .safeParse({ sessionId, coords });
  if (!parsed.success) return fail("We could not read your location. Please try again.");
  const c = parsed.data.coords;
  // Time, distance and the academy WiFi check are evaluated in the database, never trusted from the device.
  // With the service role the server passes the request's public IP (set by the host, not the browser);
  // only the server can call that function, so a student cannot claim to be on the academy WiFi.
  if (!hasServiceRoleKey() && !c) return fail("Check-in needs the academy WiFi check, which is not set up on the server yet. Please tell the academy office.");
  let { data, error } = hasServiceRoleKey()
    ? await createAdminClient().rpc("student_check_in_verified", {
      p_user: user.id, p_session: sessionId, p_lat: c?.lat ?? null, p_lng: c?.lng ?? null, p_accuracy: c?.accuracy ?? null,
      p_ip: clientIpFromHeaders(await headers()) ?? "",
    })
    : await (await createClient()).rpc("student_check_in", { p_session: sessionId, p_lat: c!.lat, p_lng: c!.lng, p_accuracy: c!.accuracy });
  // WiFi migration not applied yet (function missing): keep the old GPS check-in working instead of failing.
  if (error?.code === "PGRST202" && hasServiceRoleKey() && c) {
    ({ data, error } = await (await createClient()).rpc("student_check_in", { p_session: sessionId, p_lat: c.lat, p_lng: c.lng, p_accuracy: c.accuracy }));
  }
  // Two taps racing past the "already checked in" check: the unique (session, student) key stops the second.
  if (error?.code === "23505") return await existingPunch(user.studentId, sessionId, "You have already checked in for this session.");
  if (error) return dbError(error);
  const r = data as { ok: boolean; message: string; status?: string; code?: string };
  if (r.code === "duplicate") return await existingPunch(user.studentId, sessionId, r.message);
  if (!r.ok) return { ok: false, message: r.message, data: { code: r.code ?? null } };
  const saved = await savedPunch(user.studentId, sessionId);
  return ok(r.message, { status: saved?.status ?? r.status, check_in_at: saved?.check_in_at ?? null });
}

/** The saved attendance row (read with the student's own session, so RLS applies). */
async function savedPunch(studentId: string, sessionId: string) {
  const { data } = await (await createClient()).from("attendance").select("status, check_in_at")
    .eq("session_id", sessionId).eq("student_id", studentId).maybeSingle();
  return data;
}

/** A second punch is refused; the reply carries the first one so the popup can show "Attendance Already Marked". */
async function existingPunch(studentId: string, sessionId: string, message: string): Promise<ActionResult> {
  const saved = await savedPunch(studentId, sessionId);
  return { ok: false, message, data: { code: "duplicate", status: saved?.status ?? null, check_in_at: saved?.check_in_at ?? null } };
}

/**
 * "Continue to Dashboard" in the punch popup: stop showing it until the next sign-in, and do not open it
 * by itself again for the class it was offering (sessionId). It still opens for the next class.
 */
export async function dismissPunchPrompt(sessionId?: string | null): Promise<void> {
  const jar = await cookies();
  jar.delete(PUNCH_PROMPT_COOKIE);
  if (sessionId && z.guid().safeParse(sessionId).success) {
    jar.set(PUNCH_SKIP_COOKIE, sessionId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 18 * 3600 });
  }
}

export async function submitAssignment(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ assignment_id: z.guid(), content_text: z.string().max(20000).optional(), external_url: z.url("Enter a full link starting with https://").optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const up = await takeFile(supabase, formData, "file", "student-files", `${user.studentId}/submissions/${parsed.data.assignment_id}`);
  if (up && "error" in up) return fail(up.error, { file: [up.error] });
  const filePath = up?.file.path;
  const { data, error } = await supabase.rpc("submit_assignment", {
    p_assignment: parsed.data.assignment_id, p_text: nul(parsed.data.content_text), p_file_path: nul(filePath), p_url: nul(parsed.data.external_url),
  });
  if (error) return dbError(error);
  const r = data as { is_late: boolean; attempt: number };
  return ok(r.is_late ? "Submitted (late). Your trainer has been informed by the submission status." : `Submitted${r.attempt > 1 ? ` (attempt ${r.attempt})` : ""}. Good work!`);
}

export async function submitProject(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ project_id: z.guid(), project_url: z.url("Enter a full link starting with https://").optional(), notes: z.string().max(2000).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const up = await takeFile(supabase, formData, "file", "student-files", `${user.studentId}/projects/${parsed.data.project_id}`);
  if (up && "error" in up) return fail(up.error, { file: [up.error] });
  const filePath = up?.file.path;
  const { error } = await supabase.rpc("submit_project", { p_project: parsed.data.project_id, p_file_path: nul(filePath), p_url: nul(parsed.data.project_url), p_notes: nul(parsed.data.notes) });
  if (error) return dbError(error);
  return ok("Project submitted.");
}

export async function requestCorrection(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ session_id: z.guid(), requested_status: z.enum(["present", "late", "excused"]), reason: z.string().min(5, "Explain what happened").max(1000) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("attendance_correction_requests").insert({ ...parsed.data, student_id: user.studentId, requested_by: user.id });
  if (error) return error.code === "23505" ? fail("You already have a pending request for this session.") : dbError(error);
  return ok("Correction request sent. An admin will review it.");
}

export async function requestLeave(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"), end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"), reason: z.string().min(5, "Give a reason").max(1000) })
    .refine((v) => v.end_date >= v.start_date, { message: "End date must be on or after the start date", path: ["end_date"] }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("leave_requests").insert({ ...parsed.data, student_id: user.studentId });
  if (error) return dbError(error);
  return ok("Leave request submitted.");
}

export async function updateMyProfile(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(studentSelfSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const update: { phone: string; address: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null; skills: string[]; portfolio_url: string | null; resume_url: string | null; resume_path?: string } = {
    phone: v.phone, address: v.address ?? null, emergency_contact_name: v.emergency_contact_name ?? null, emergency_contact_phone: v.emergency_contact_phone ?? null,
    skills: (v.skills ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30), portfolio_url: v.portfolio_url ?? null,
    resume_url: v.resume_url ?? null,
  };
  const resume = await takeFile(supabase, formData, "resume", "student-files", `${user.studentId}/resume`, ["pdf", "doc", "docx"]);
  if (resume && "error" in resume) return fail(resume.error, { resume: [resume.error] });
  if (resume) update.resume_path = resume.file.path;
  const { error } = await supabase.from("students").update(update).eq("id", user.studentId);
  if (error) return dbError(error);
  return ok("Profile updated.");
}

export async function submitInternshipReport(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ internship_id: z.guid(), week_number: z.coerce.number().int().min(1).max(104), summary: z.string().min(10, "Write at least a few sentences").max(5000), hours_worked: z.coerce.number().min(0).max(168).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const up = await takeFile(supabase, formData, "file", "student-files", `${user.studentId}/internship`);
  if (up && "error" in up) return fail(up.error, { file: [up.error] });
  const filePath = up?.file.path ?? null;
  const v = parsed.data;
  const { data: existing } = await supabase.from("internship_reports").select("id, status").eq("internship_id", v.internship_id).eq("week_number", v.week_number).maybeSingle();
  if (existing?.status === "approved") return fail(`Week ${v.week_number} is already approved.`);
  const payload = { internship_id: v.internship_id, week_number: v.week_number, summary: v.summary, hours_worked: v.hours_worked ?? null, ...(filePath ? { file_path: filePath } : {}) };
  const { error } = existing ? await supabase.from("internship_reports").update(payload).eq("id", existing.id) : await supabase.from("internship_reports").insert(payload);
  if (error) return dbError(error);
  return ok(existing ? `Week ${v.week_number} report updated.` : `Week ${v.week_number} report submitted.`);
}
