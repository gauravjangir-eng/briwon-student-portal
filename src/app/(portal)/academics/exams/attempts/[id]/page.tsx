import { notFound } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Textarea } from "@/components/ui/input";
import { gradeAnswer, saveAttemptFeedback } from "@/lib/actions/exams";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Mark exam attempt" };

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin", "trainer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: a } = await supabase.from("exam_attempts").select("*, exams(id, title, pass_pct), students(full_name, student_code)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [{ data: paper }, { data: answers }] = await Promise.all([
    supabase.from("exam_paper").select("question_id, marks, exam_questions_bank(kind, prompt, options, correct_options)").eq("exam_id", a.exam_id),
    supabase.from("exam_answers").select("*").eq("attempt_id", id),
  ]);
  const byQ = new Map((paper ?? []).map((p) => [p.question_id, p]));
  const ans = new Map((answers ?? []).map((x) => [x.question_id, x]));
  const order = a.question_order.filter((q) => byQ.has(q));

  return (
    <>
      <PageHeader back={{ href: `/academics/exams/${a.exam_id}`, label: a.exams?.title ?? "Exam" }} title={`${a.students?.full_name} · attempt ${a.attempt_no}`}
        description={<span className="flex flex-wrap items-center gap-2">{a.students?.student_code} · started {formatDateTime(a.started_at)} · {a.submitted_at ? `submitted ${formatDateTime(a.submitted_at)}` : "in progress"}{a.auto_submitted && <Badge tone="amber">Submitted automatically when time ran out</Badge>}
          {a.total_score != null && <Badge tone="blue">{a.total_score} / {a.max_score}</Badge>}</span>} />
      {a.status === "in_progress" && <p className="mb-4 text-sm text-muted">The student has not submitted yet. Marking opens after submission.</p>}
      <div className="space-y-4">
        {order.map((qid, i) => {
          const p = byQ.get(qid)!; const q = p.exam_questions_bank!; const x = ans.get(qid);
          const opts = (q.options as string[] | null) ?? [];
          return (
            <Card key={qid}>
              <CardBody>
                <p className="text-xs text-muted">Question {i + 1} · {q.kind === "mcq" ? "MCQ" : "Written"} · {p.marks} marks</p>
                <p className="mt-1 whitespace-pre-wrap text-sm font-medium">{q.prompt}</p>
                {q.kind === "mcq" ? (
                  <>
                    <ul className="mt-2 space-y-1 text-sm">
                      {opts.map((o, idx) => {
                        const chosen = x?.selected_options?.includes(idx); const right = q.correct_options?.includes(idx);
                        return <li key={idx} className={cn("flex items-center gap-2", right && "text-emerald-700", chosen && !right && "text-red-700")}>{chosen ? (right ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />) : <span className="inline-block size-4" />}{o}{right && <span className="text-xs">(correct)</span>}</li>;
                      })}
                    </ul>
                    <p className="mt-2 text-sm">Auto-marked: <b>{x?.auto_marks ?? "—"}</b> / {p.marks}</p>
                  </>
                ) : (
                  <>
                    <div className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{x?.answer_text?.trim() || <span className="text-muted">No answer</span>}</div>
                    {a.status !== "in_progress" && (
                      <ActionForm action={gradeAnswer} onSuccessClose={false} className="mt-3">
                        <input type="hidden" name="attempt_id" value={a.id} /><input type="hidden" name="question_id" value={qid} />
                        <div className="grid gap-3 sm:grid-cols-4">
                          <FormField label={`Marks (0–${p.marks})`} name="marks" required><Input id={`m-${qid}`} name="marks" type="number" min={0} max={Number(p.marks)} step={0.5} defaultValue={x?.awarded_marks ?? ""} /></FormField>
                          <div className="sm:col-span-3"><FormField label="Feedback to the student" name="feedback"><Input id={`f-${qid}`} name="feedback" defaultValue={x?.grader_feedback ?? ""} maxLength={2000} /></FormField></div>
                        </div>
                        <div className="flex items-center justify-end gap-3">{x?.graded_at && <span className="text-xs text-muted">Marked {formatDateTime(x.graded_at)}</span>}<SubmitButton size="sm">Save marks</SubmitButton></div>
                      </ActionForm>
                    )}
                  </>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
      {a.status !== "in_progress" && (
        <Card className="mt-6">
          <CardHeader title="Overall feedback" description="Shown to the student with the result." />
          <CardBody>
            <ActionForm action={saveAttemptFeedback} onSuccessClose={false}>
              <input type="hidden" name="attempt_id" value={a.id} />
              <Textarea name="feedback" defaultValue={a.feedback ?? ""} maxLength={2000} aria-label="Overall feedback" />
              <div className="flex justify-end"><SubmitButton>Save feedback</SubmitButton></div>
            </ActionForm>
          </CardBody>
        </Card>
      )}
    </>
  );
}
