"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { leaveSchema, staffProfileSchema } from "@/lib/erp-validation";
import type { TablesInsert } from "@/lib/database.types";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;
const skillsOf = (s?: string) => [...new Set((s ?? "").split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 20);

/** Admin edits all HR fields; a mentor edits only bio, skills and qualifications (the database enforces this too). */
export async function saveStaffProfile(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "trainer");
  const parsed = parseForm(staffProfileSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (user.role === "trainer" && v.trainer_id !== user.trainerId) return fail("You can only edit your own profile.");
  const row: TablesInsert<"staff_profiles"> = user.role === "admin"
    ? { trainer_id: v.trainer_id, employment_type: v.employment_type ?? null, joining_date: v.joining_date ?? null, qualifications: v.qualifications ?? null,
        experience_years: v.experience_years ?? null, skills: skillsOf(v.skills), bio: v.bio ?? null, max_weekly_hours: v.max_weekly_hours ?? null, admin_notes: v.admin_notes ?? null }
    : { trainer_id: v.trainer_id, qualifications: v.qualifications ?? null, skills: skillsOf(v.skills), bio: v.bio ?? null };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_profiles").upsert(row, { onConflict: "trainer_id" });
  if (error) return dbError(error);
  return ok("Saved.");
}

export async function requestLeave(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "trainer");
  const parsed = parseForm(leaveSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const trainerId = user.role === "admin" ? v.trainer_id : user.trainerId;
  if (!trainerId) return fail("Choose the mentor.", { trainer_id: ["Choose the mentor"] });
  const supabase = await createClient();
  const { error } = await supabase.from("staff_leave").insert({ trainer_id: trainerId, kind: v.kind, start_date: v.start_date, end_date: v.end_date, reason: v.reason, status: user.role === "admin" ? "approved" : "pending" });
  if (error) return dbError(error);
  return ok(user.role === "admin" ? "Leave recorded as approved." : "Leave request sent to the admin.");
}

export async function decideLeave(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ id: z.guid(), status: z.enum(["approved", "rejected", "cancelled"]), review_note: z.string().max(500).optional() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (user.role === "trainer" && v.status !== "cancelled") return fail("An admin approves leave.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_leave").update({ status: v.status, ...(v.review_note ? { review_note: v.review_note } : {}) }).eq("id", v.id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return fail("Leave request not found.");
  return ok(v.status === "approved" ? "Approved. Reassign any classes listed on those days." : v.status === "rejected" ? "Rejected." : "Cancelled.");
}
