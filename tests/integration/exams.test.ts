/**
 * C. Online exams: question bank, timing, attempts, auto-marking, grading, result visibility.
 * LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const FSWD = "b0000000-0000-0000-0000-000000000001";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!run)("C · online exams", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student2: SupabaseClient, student3: SupabaseClient, student4: SupabaseClient, service: SupabaseClient;
  let courseId: string, q1: string, q2: string, q3: string, examId: string, attemptId: string;

  beforeAll(async () => {
    [admin, trainer, trainer2, student2, student3, student4] = await Promise.all([
      signIn("admin@example.com"), signIn("trainer@example.com"), signIn("trainer2@example.com"),
      signIn("student2@example.com"), signIn("student3@example.com"), signIn("student4@example.com"),
    ]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    courseId = (await service.from("batches").select("course_id").eq("id", FSWD).single()).data!.course_id;
    await service.from("exams").delete().like("title", "TEST %");
    await service.from("exam_questions_bank").delete().like("prompt", "TEST %");
  });
  afterAll(async () => {
    if (!run) return;
    await service.from("exams").delete().like("title", "TEST %");
    await service.from("exam_questions_bank").delete().like("prompt", "TEST %");
  });

  it("mentors of the course build the question bank; others cannot", async () => {
    const mk = (c: SupabaseClient, row: Record<string, unknown>) => c.from("exam_questions_bank").insert({ course_id: courseId, status: "approved", ...row }).select("id").single();
    expect((await mk(student2, { kind: "descriptive", prompt: "TEST student question" })).error).not.toBeNull();
    expect((await mk(trainer2, { kind: "descriptive", prompt: "TEST other mentor" })).error).not.toBeNull();
    expect((await mk(trainer, { kind: "mcq", prompt: "TEST bad option", options: ["a", "b"], correct_options: [3] })).error?.message).toMatch(/does not exist/);
    expect((await mk(trainer, { kind: "mcq", prompt: "TEST no options", options: null, correct_options: [0] })).error).not.toBeNull();
    const a = await mk(trainer, { kind: "mcq", prompt: "TEST HTML stands for?", options: ["HyperText Markup Language", "High Text"], correct_options: [0], marks: 2 });
    const b = await mk(trainer, { kind: "mcq", prompt: "TEST pick the JS frameworks", options: ["React", "Django", "Vue"], correct_options: [0, 2], marks: 2 });
    const c = await mk(trainer, { kind: "descriptive", prompt: "TEST explain the box model", marks: 6 });
    [q1, q2, q3] = [a.data!.id, b.data!.id, c.data!.id];
    expect(a.error ?? b.error ?? c.error).toBeNull();
    expect((await student2.from("exam_questions_bank").select("id").eq("id", q1)).data).toHaveLength(0);
  });

  it("an exam needs questions before publishing; students never read the paper", async () => {
    const now = Date.now();
    const e = await trainer.from("exams").insert({ title: "TEST module quiz", batch_id: FSWD, duration_min: 30, opens_at: new Date(now - 60_000).toISOString(), closes_at: new Date(now + 3600_000).toISOString(), max_attempts: 1 }).select("id").single();
    expect(e.error).toBeNull();
    examId = e.data!.id;
    expect((await trainer.from("exams").update({ status: "published" }).eq("id", examId)).error?.message).toMatch(/at least one question/);
    const draft = await service.from("exam_questions_bank").insert({ course_id: courseId, kind: "descriptive", prompt: "TEST draft q" }).select("id").single();
    expect((await trainer.from("exam_paper").insert({ exam_id: examId, question_id: draft.data!.id, marks: 1 })).error?.message).toMatch(/approved/);
    expect((await trainer.from("exam_paper").insert([q1, q2, q3].map((q, i) => ({ exam_id: examId, question_id: q, position: i + 1, marks: [2, 2, 6][i] })))).error).toBeNull();
    expect((await student2.from("exams").select("id").eq("id", examId)).data).toHaveLength(0); // draft hidden
    expect((await trainer.from("exams").update({ status: "published" }).eq("id", examId)).error).toBeNull();
    expect((await student2.from("exams").select("id").eq("id", examId)).data).toHaveLength(1);
    expect((await student4.from("exams").select("id").eq("id", examId)).data).toHaveLength(0); // other batch
    expect((await student2.from("exam_paper").select("question_id").eq("exam_id", examId)).data).toHaveLength(0);
  });

  it("starts an attempt with a server deadline and never sends answers to the student", async () => {
    expect((await student4.rpc("start_exam_attempt", { p_exam: examId })).error).not.toBeNull();
    const s = await student2.rpc("start_exam_attempt", { p_exam: examId });
    expect(s.error).toBeNull();
    attemptId = s.data as string;
    expect((await student2.rpc("start_exam_attempt", { p_exam: examId })).data).toBe(attemptId); // resume, not a new attempt
    const { data: paper } = await student2.rpc("exam_attempt_paper", { p_attempt: attemptId });
    expect(paper.questions).toHaveLength(3);
    expect(JSON.stringify(paper)).not.toMatch(/correct/);
    const dl = new Date(paper.deadline_at).getTime() - new Date(paper.server_now).getTime();
    expect(dl).toBeGreaterThan(29 * 60_000);
    expect(dl).toBeLessThanOrEqual(30 * 60_000);
    expect((await student3.rpc("exam_attempt_paper", { p_attempt: attemptId })).error).not.toBeNull();
    expect((await student2.from("exam_attempts").select("id").eq("id", attemptId)).data).toHaveLength(0);
  });

  it("auto-saves answers, refuses invalid ones and anything after the deadline", async () => {
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q1, p_selected: [0] })).error).toBeNull();
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q1, p_selected: [5] })).error?.message).toMatch(/Invalid option/);
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q2, p_selected: [0] })).error).toBeNull(); // partially right = 0
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q3, p_text: "Content, padding, border, margin." })).error).toBeNull();
    expect((await student3.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q1, p_selected: [1] })).error).not.toBeNull();
    // time out a copy: move the deadline into the past on the server
    await service.from("exam_attempts").update({ deadline_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", attemptId);
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q1, p_selected: [1] })).error?.message).toMatch(/Time is up/);
    await service.from("exam_attempts").update({ deadline_at: new Date(Date.now() + 600_000).toISOString() }).eq("id", attemptId);
  });

  it("submits, marks MCQ automatically and hides marks until the descriptive answer is graded", async () => {
    expect((await student2.rpc("submit_exam_attempt", { p_attempt: attemptId })).data).toBe("submitted");
    expect((await student2.rpc("save_exam_answer", { p_attempt: attemptId, p_question: q1, p_selected: [0] })).error?.message).toMatch(/already submitted/);
    const { data: mine } = await student2.rpc("my_exam_attempts", { p_exam: examId });
    expect(mine[0]).toMatchObject({ status: "submitted", results_visible: false, total_score: null });
    expect((await student2.rpc("my_exam_result", { p_attempt: attemptId })).data).toBeNull();
    const { data: staffView } = await trainer.from("exam_attempts").select("mcq_score, status").eq("id", attemptId).single();
    expect(staffView).toMatchObject({ mcq_score: 2, status: "submitted" });
    // only one attempt allowed
    expect((await student2.rpc("start_exam_attempt", { p_exam: examId })).error?.message).toMatch(/all your attempts/);
  });

  it("only the batch mentor grades, within the question's marks", async () => {
    expect((await trainer2.rpc("grade_exam_answer", { p_attempt: attemptId, p_question: q3, p_marks: 5 })).error).not.toBeNull();
    expect((await student2.rpc("grade_exam_answer", { p_attempt: attemptId, p_question: q3, p_marks: 6 })).error).not.toBeNull();
    expect((await trainer.rpc("grade_exam_answer", { p_attempt: attemptId, p_question: q3, p_marks: 7 })).error?.message).toMatch(/between 0 and 6/);
    expect((await trainer.rpc("grade_exam_answer", { p_attempt: attemptId, p_question: q3, p_marks: 5, p_feedback: "Good, add an example." })).error).toBeNull();
    const { data: mine } = await student2.rpc("my_exam_attempts", { p_exam: examId });
    expect(mine[0]).toMatchObject({ status: "evaluated", results_visible: true, total_score: 7, max_score: 10, passed: true });
    const { data: result } = await student2.rpc("my_exam_result", { p_attempt: attemptId });
    expect(result.questions.map((q: { scored: number }) => q.scored)).toEqual([2, 0, 5]);
    const { data: note } = await student2.from("notifications").select("title").eq("type", "exam").like("title", "Result ready: TEST module quiz");
    expect(note?.length).toBeGreaterThan(0);
    const { data: audit } = await admin.from("audit_logs").select("action").eq("entity_id", attemptId).eq("action", "exam_answer_graded");
    expect(audit).toHaveLength(1);
  });

  it("locks the paper and timing once attempts exist", async () => {
    expect((await trainer.from("exam_paper").delete().eq("exam_id", examId).eq("question_id", q1)).error?.message).toMatch(/already started/);
    expect((await trainer.from("exams").update({ duration_min: 90 }).eq("id", examId)).error?.message).toMatch(/locked/);
    expect((await trainer.from("exams").update({ closes_at: new Date(Date.now() + 7200_000).toISOString() }).eq("id", examId)).error).toBeNull();
  });

  it("auto-submits abandoned attempts after the deadline; manual results wait for release", async () => {
    const now = Date.now();
    const e = await trainer.from("exams").insert({ title: "TEST timed manual", batch_id: FSWD, duration_min: 10, opens_at: new Date(now - 60_000).toISOString(), closes_at: new Date(now + 3600_000).toISOString(), results_mode: "manual" }).select("id").single();
    await trainer.from("exam_paper").insert({ exam_id: e.data!.id, question_id: q1, marks: 2 });
    await trainer.from("exams").update({ status: "published" }).eq("id", e.data!.id);
    const a = (await student3.rpc("start_exam_attempt", { p_exam: e.data!.id })).data as string;
    await student3.rpc("save_exam_answer", { p_attempt: a, p_question: q1, p_selected: [0] });
    await service.from("exam_attempts").update({ deadline_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", a);
    expect((await service.rpc("close_expired_exam_attempts_internal")).data).toBeGreaterThanOrEqual(1);
    const { data: row } = await service.from("exam_attempts").select("status, auto_submitted, total_score").eq("id", a).single();
    expect(row).toMatchObject({ status: "evaluated", auto_submitted: true, total_score: 2 });
    expect((await student3.rpc("my_exam_attempts", { p_exam: e.data!.id })).data[0]).toMatchObject({ results_visible: false, total_score: null });
    expect((await trainer2.rpc("release_exam_results", { p_exam: e.data!.id })).error).not.toBeNull();
    expect((await trainer.rpc("release_exam_results", { p_exam: e.data!.id })).error).toBeNull();
    expect((await student3.rpc("my_exam_attempts", { p_exam: e.data!.id })).data[0]).toMatchObject({ results_visible: true, total_score: 2 });
  });

  it("refuses to start outside the open window", async () => {
    const now = Date.now();
    const e = await trainer.from("exams").insert({ title: "TEST future exam", batch_id: FSWD, duration_min: 10, opens_at: new Date(now + 86400_000).toISOString(), closes_at: new Date(now + 2 * 86400_000).toISOString() }).select("id").single();
    await trainer.from("exam_paper").insert({ exam_id: e.data!.id, question_id: q1, marks: 2 });
    await trainer.from("exams").update({ status: "published" }).eq("id", e.data!.id);
    expect((await student2.rpc("start_exam_attempt", { p_exam: e.data!.id })).error?.message).toMatch(/not opened yet/);
  });
});
