"use server";
import { z } from "zod";
import { requireRole, requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { lessonProgressSchema, lessonSchema } from "@/lib/validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

/** Admin: add or edit a lesson. New lessons default to draft so unapproved content never reaches students. */
export async function saveLesson(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(lessonSchema, formData);
  if (parsed.error) return parsed.error;
  // course_id comes with the form for the page; it is not a column of lessons
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, course_id, ...v } = parsed.data;
  const payload = {
    ...v,
    summary: v.summary ?? null, content: v.content ?? null, video_url: v.video_url ?? null,
    resource_url: v.resource_url ?? null, duration_minutes: v.duration_minutes ?? null,
  };
  const supabase = await createClient();
  let position = v.position;
  if (!position) {
    if (id) return fail("Enter a position.", { position: ["Required"] });
    const { data: last } = await supabase.from("lessons").select("position").eq("module_id", v.module_id).order("position", { ascending: false }).limit(1).maybeSingle();
    position = (last?.position ?? 0) + 1;
  }
  const { error } = id
    ? await supabase.from("lessons").update({ ...payload, position }).eq("id", id)
    : await supabase.from("lessons").insert({ ...payload, position, created_by: user.id });
  if (error) return error.code === "23505" ? fail("Another lesson in this module already uses that position.", { position: ["Already used"] }) : dbError(error);
  return ok(id ? "Lesson saved." : v.status === "published" ? "Lesson published. Enrolled students were notified." : "Lesson saved as draft.");
}

/** Admin: publish or move back to draft. */
export async function setLessonStatus(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), course_id: z.guid(), status: z.enum(["draft", "published"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("lessons").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok(parsed.data.status === "published" ? "Lesson published. Enrolled students were notified." : "Lesson moved back to draft. Students no longer see it.");
}

export async function deleteLesson(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), course_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("lessons").delete().eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok("Lesson removed.");
}

/** Student: tick or untick a lesson as completed. RLS checks the student can see the lesson; the time is the server's. */
export async function setLessonDone(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(lessonProgressSchema, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  if (parsed.data.done === "1") {
    const { error } = await supabase.from("lesson_progress").upsert({ student_id: user.studentId, lesson_id: parsed.data.lesson_id }, { onConflict: "student_id,lesson_id", ignoreDuplicates: true });
    if (error) return error.code === "42501" ? fail("This lesson is not available to you.") : dbError(error);
    return ok("Marked as completed.");
  }
  const { error } = await supabase.from("lesson_progress").delete().eq("student_id", user.studentId).eq("lesson_id", parsed.data.lesson_id);
  if (error) return dbError(error);
  return ok("Marked as not completed.");
}
