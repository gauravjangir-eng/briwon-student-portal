"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayInAcademy } from "@/lib/utils";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

const followupSchema = z.object({
  student_id: z.guid(),
  note: z.string().min(2, "Write a short note").max(1000, "Keep it under 1000 characters"),
  follow_up_on: z.iso.date("Pick a valid date").optional(),
  close_id: z.guid().optional(),
});

/** Admin writes a follow-up note ("called, parent says back Monday"), optionally with a date to check again. */
export async function addFollowup(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(followupSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.follow_up_on && v.follow_up_on < todayInAcademy()) return fail("The follow-up date cannot be in the past.", { follow_up_on: ["Pick today or a later date"] });
  const supabase = await createClient();
  // Writing a new note closes the open one it answers, so each student has one open follow-up at a time.
  if (v.close_id) {
    const { error } = await supabase.from("student_followups").update({ status: "done" }).eq("id", v.close_id).eq("student_id", v.student_id);
    if (error) return dbError(error);
  }
  const { error } = await supabase.from("student_followups").insert({
    student_id: v.student_id, note: v.note, follow_up_on: v.follow_up_on ?? null, status: v.follow_up_on ? "open" : "done",
  });
  if (error) return dbError(error);
  return ok(v.follow_up_on ? "Note saved. You will be reminded on that day." : "Note saved.");
}

export async function closeFollowup(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.from("student_followups").update({ status: "done" }).eq("id", parsed.data.id).eq("status", "open").select("id");
  if (error) return dbError(error);
  if (!data?.length) return fail("This follow-up was already closed.");
  return ok("Follow-up marked done.");
}
