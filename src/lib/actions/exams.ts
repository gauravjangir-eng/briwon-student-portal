"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { examSchema, parseCorrect, parseOptions, questionSchema } from "@/lib/erp-validation";
import { academyLocalToIso } from "@/lib/utils";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;
const staff = () => requireRole("admin", "trainer");

// ---------- Question bank ----------
export async function saveQuestion(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await staff();
  const parsed = parseForm(questionSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const opts = v.kind === "mcq" ? parseOptions(v.options) : null;
  const supabase = await createClient();
  const { error } = await supabase.from("exam_questions_bank").insert({
    course_id: v.course_id, module_id: v.module_id ?? null, kind: v.kind, prompt: v.prompt, marks: v.marks, explanation: v.explanation ?? null,
    options: opts, correct_options: opts ? parseCorrect(v.correct, opts.length) : null,
    status: v.approve ? "approved" : "draft", created_by: user.id,
  });
  if (error) return dbError(error);
  return ok(v.approve ? "Question added and approved." : "Question saved as a draft. Approve it to use it in exams.");
}

export async function setQuestionStatus(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ id: z.guid(), status: z.enum(["draft", "approved", "retired"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.from("exam_questions_bank").update({ status: parsed.data.status }).eq("id", parsed.data.id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return fail("Not allowed.");
  return ok(`Question ${parsed.data.status}.`);
}

// ---------- Exams ----------
export async function saveExam(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await staff();
  const parsed = parseForm(examSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const row = {
    title: v.title, instructions: v.instructions ?? null, batch_id: v.batch_id, module_id: v.module_id ?? null, duration_min: v.duration_min,
    opens_at: academyLocalToIso(v.open_date, v.open_time), closes_at: academyLocalToIso(v.close_date, v.close_time),
    max_attempts: v.max_attempts, pass_pct: v.pass_pct, shuffle_questions: v.shuffle_questions, results_mode: v.results_mode,
  };
  const supabase = await createClient();
  if (v.id) {
    const { error } = await supabase.from("exams").update(row).eq("id", v.id);
    if (error) return dbError(error);
    return ok("Exam updated.");
  }
  const { data, error } = await supabase.from("exams").insert({ ...row, created_by: user.id }).select("id").single();
  if (error) return dbError(error);
  return ok("Exam created as a draft. Add questions, then publish.", { id: data.id });
}

export async function addExamQuestion(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ exam_id: z.guid(), question_id: z.guid("Choose a question"), marks: z.coerce.number().positive().max(100).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data: q } = await supabase.from("exam_questions_bank").select("marks").eq("id", parsed.data.question_id).maybeSingle();
  if (!q) return fail("Question not found.");
  const { data: last } = await supabase.from("exam_paper").select("position").eq("exam_id", parsed.data.exam_id).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("exam_paper").insert({ exam_id: parsed.data.exam_id, question_id: parsed.data.question_id, marks: parsed.data.marks ?? q.marks, position: (last?.position ?? 0) + 1 });
  if (error) return error.code === "23505" ? fail("This question is already in the exam.") : dbError(error);
  return ok("Question added.");
}

export async function removeExamQuestion(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ exam_id: z.guid(), question_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("exam_paper").delete().eq("exam_id", parsed.data.exam_id).eq("question_id", parsed.data.question_id);
  if (error) return dbError(error);
  return ok("Question removed.");
}

export async function setExamStatus(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ id: z.guid(), status: z.enum(["published", "closed"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("exams").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok(parsed.data.status === "published" ? "Exam published. Students of the batch were notified." : "Exam closed. No new attempts can start.");
}

export async function gradeAnswer(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ attempt_id: z.guid(), question_id: z.guid(), marks: z.coerce.number("Enter marks").min(0), feedback: z.string().max(2000).optional() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("grade_exam_answer", { p_attempt: v.attempt_id, p_question: v.question_id, p_marks: v.marks, p_feedback: v.feedback ?? null! });
  if (error) return dbError(error);
  return ok("Marks saved.");
}

export async function saveAttemptFeedback(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ attempt_id: z.guid(), feedback: z.string().max(2000).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_exam_feedback", { p_attempt: parsed.data.attempt_id, p_feedback: parsed.data.feedback ?? "" });
  if (error) return dbError(error);
  return ok("Feedback saved.");
}

export async function releaseResults(_: Prev, formData: FormData): Promise<ActionResult> {
  await staff();
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("release_exam_results", { p_exam: parsed.data.id });
  if (error) return dbError(error);
  return ok(`Results released. ${data ?? 0} student(s) notified.`);
}

// ---------- Student ----------
export async function startExam(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("student");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_exam_attempt", { p_exam: parsed.data.id });
  if (error) return dbError(error);
  return ok("Exam started. The timer is running.");
}

/** Auto-save one answer. Returns the server save time, or an error message (e.g. time is up). */
export async function saveAnswer(attemptId: string, questionId: string, selected: number[] | null, text: string | null): Promise<{ ok: boolean; message?: string; savedAt?: string }> {
  await requireRole("student");
  const ids = z.object({ a: z.guid(), q: z.guid() }).safeParse({ a: attemptId, q: questionId });
  if (!ids.success) return { ok: false, message: "Invalid answer." };
  if (text && text.length > 10000) return { ok: false, message: "Answer is too long (10,000 characters max)." };
  if (selected && (selected.length > 8 || selected.some((n) => !Number.isInteger(n)))) return { ok: false, message: "Invalid option." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_exam_answer", { p_attempt: attemptId, p_question: questionId, p_selected: selected ?? null!, p_text: text ?? null! });
  if (error) return { ok: false, message: dbError(error).message };
  return { ok: true, savedAt: data as string };
}

export async function submitExam(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("student");
  const parsed = parseForm(z.object({ attempt_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_exam_attempt", { p_attempt: parsed.data.attempt_id });
  if (error) return dbError(error);
  return ok(data === "evaluated" ? "Submitted and marked." : "Submitted. Your mentor will mark the written answers.");
}
