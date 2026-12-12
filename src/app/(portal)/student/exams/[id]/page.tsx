import { notFound } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { previewExamAttempts } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/client";
import { startExam } from "@/lib/actions/exams";
import { cn, formatDateTime } from "@/lib/utils";
import { ExamRunner, type Paper } from "./runner";

export const metadata = { title: "Exam" };
type ResultQ = { prompt: string; kind: string; options: string[] | null; correct: number[] | null; selected: number[] | null; text: string | null; marks: number; scored: number; feedback: string | null; explanation: string | null };

export default async function StudentExamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attempt?: string }> }) {
  const user = await requireViewer("student");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const scope = await previewScope(user);
  let eq = supabase.from("exams").select("id, title, instructions, opens_at, closes_at, duration_min, max_attempts, pass_pct, status, modules(title)").eq("id", id).neq("status", "draft");
  if (scope) eq = eq.in("batch_id", scope.batchIds);
  const { data: e } = await eq.maybeSingle();
  if (!e) notFound();
  if (scope) return <PreviewExam exam={e} attempts={(await previewExamAttempts(supabase, user.studentId!, id)).data} />;
  let { data: attempts } = await supabase.rpc("my_exam_attempts", { p_exam: id });
  const expired = (attempts ?? []).find((a) => a.status === "in_progress" && new Date(a.deadline_at).getTime() + 15_000 <= Date.now());
  if (expired) { // time ran out while the page was closed: submit it now with the saved answers
    await supabase.rpc("submit_exam_attempt", { p_attempt: expired.attempt_id });
    ({ data: attempts } = await supabase.rpc("my_exam_attempts", { p_exam: id }));
  }
  const current = (attempts ?? []).find((a) => a.status === "in_progress");
  const now = Date.now();
  const open = e.status === "published" && new Date(e.opens_at).getTime() <= now && new Date(e.closes_at).getTime() > now;
  const canStart = open && !current && (attempts?.length ?? 0) < e.max_attempts;

  if (current && new Date(current.deadline_at).getTime() + 15_000 > now) {
    const { data: paper } = await supabase.rpc("exam_attempt_paper", { p_attempt: current.attempt_id });
    if (paper) return (<><PageHeader back={{ href: "/student/exams", label: "My exams" }} title={e.title} description={`Attempt ${current.attempt_no} of ${e.max_attempts}`} /><ExamRunner paper={paper as unknown as Paper} /></>);
  }
  const shown = (attempts ?? []).find((a) => a.attempt_id === sp.attempt) ?? (attempts ?? []).find((a) => a.results_visible);
  const { data: result } = shown?.results_visible ? await supabase.rpc("my_exam_result", { p_attempt: shown.attempt_id }) : { data: null };
  const r = result as { total: number; max: number; feedback: string | null; questions: ResultQ[] } | null;

  return (
    <>
      <PageHeader back={{ href: "/student/exams", label: "My exams" }} title={e.title} description={e.modules?.title ?? "Course test"}
        actions={canStart && <ConfirmAction action={startExam} fields={{ id: e.id }} size="md" variant="primary" label={attempts?.length ? "Start next attempt" : "Start exam"} confirmLabel="Start now"
          title="Start the exam?" description={`The ${e.duration_min}-minute timer starts now and keeps running even if you close the page. It also stops when the exam closes at ${formatDateTime(e.closes_at)}.`} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="About this exam" />
          <CardBody>
            <DescriptionList cols={1} items={[["Duration", `${e.duration_min} minutes`], ["Opens", formatDateTime(e.opens_at)], ["Closes", formatDateTime(e.closes_at)], ["Attempts", `${attempts?.length ?? 0} of ${e.max_attempts} used`], ["Pass mark", `${e.pass_pct}%`]]} />
            {e.instructions && <p className="mt-3 whitespace-pre-wrap text-sm">{e.instructions}</p>}
            {!open && !attempts?.length && <div className="mt-3"><InfoNote>{new Date(e.opens_at).getTime() > now ? "This exam has not opened yet." : "This exam is closed."}</InfoNote></div>}
          </CardBody>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          {(attempts ?? []).map((a) => (
            <Card key={a.attempt_id}>
              <CardBody className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Attempt {a.attempt_no} · submitted {a.submitted_at ? formatDateTime(a.submitted_at) : "—"}{a.auto_submitted && <Badge tone="amber" className="ml-2">Time ran out</Badge>}</span>
                {a.results_visible ? <Badge tone={a.passed ? "green" : "red"}>{a.total_score} / {a.max_score} · {a.passed ? "Passed" : "Not passed"}</Badge> : <Badge tone="violet">Waiting for marks</Badge>}
              </CardBody>
            </Card>
          ))}
          {r && (
            <Card>
              <CardHeader title={`Result: ${r.total} / ${r.max}`} description={r.feedback ? `Mentor feedback: ${r.feedback}` : undefined} />
              <CardBody className="space-y-4">
                {r.questions.map((q, i) => (
                  <div key={i} className="border-b border-line pb-4 last:border-0">
                    <p className="text-xs text-muted">Question {i + 1} · {q.scored} / {q.marks}</p>
                    <p className="whitespace-pre-wrap text-sm font-medium">{q.prompt}</p>
                    {q.kind === "mcq" ? (
                      <ul className="mt-1 space-y-1 text-sm">
                        {(q.options ?? []).map((o, idx) => {
                          const chosen = q.selected?.includes(idx); const right = q.correct?.includes(idx);
                          return <li key={idx} className={cn("flex items-center gap-2", right && "text-emerald-700", chosen && !right && "text-red-700")}>{chosen ? (right ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />) : <span className="inline-block size-4" />}{o}{right && " (correct)"}</li>;
                        })}
                      </ul>
                    ) : <p className="mt-1 whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{q.text || "No answer"}</p>}
                    {q.feedback && <p className="mt-1 text-sm">Feedback: {q.feedback}</p>}
                    {q.explanation && <p className="mt-1 text-xs text-muted">Explanation: {q.explanation}</p>}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

/** Admin preview: the exam as the student sees it, with their attempts and scores. Nothing can be started. */
function PreviewExam({ exam: e, attempts }: {
  exam: { title: string; instructions: string | null; opens_at: string; closes_at: string; duration_min: number; max_attempts: number; pass_pct: number; modules: { title: string } | null };
  attempts: { attempt_id: string; attempt_no: number; status: string; submitted_at: string | null; auto_submitted: boolean; results_visible: boolean; total_score: number | null; max_score: number | null; passed: boolean | null }[];
}) {
  return (
    <>
      <PageHeader back={{ href: "/student/exams", label: "My exams" }} title={e.title} description={e.modules?.title ?? "Course test"} />
      <div className="mb-4"><InfoNote>Preview: only the student can start this exam. Full answers are on the exam&apos;s marking page under Online Exams.</InfoNote></div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="About this exam" />
          <CardBody>
            <DescriptionList cols={1} items={[["Duration", `${e.duration_min} minutes`], ["Opens", formatDateTime(e.opens_at)], ["Closes", formatDateTime(e.closes_at)], ["Attempts", `${attempts.length} of ${e.max_attempts} used`], ["Pass mark", `${e.pass_pct}%`]]} />
            {e.instructions && <p className="mt-3 whitespace-pre-wrap text-sm">{e.instructions}</p>}
          </CardBody>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          {!attempts.length && <Card><CardBody className="text-sm text-muted">No attempts yet.</CardBody></Card>}
          {attempts.map((a) => (
            <Card key={a.attempt_id}>
              <CardBody className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Attempt {a.attempt_no} · {a.status === "in_progress" ? "in progress" : `submitted ${a.submitted_at ? formatDateTime(a.submitted_at) : "—"}`}{a.auto_submitted && <Badge tone="amber" className="ml-2">Time ran out</Badge>}</span>
                {a.results_visible ? <Badge tone={a.passed ? "green" : "red"}>{a.total_score} / {a.max_score} · {a.passed ? "Passed" : "Not passed"}</Badge> : a.status === "in_progress" ? <Badge tone="amber">In progress</Badge> : <Badge tone="violet">Waiting for marks</Badge>}
              </CardBody>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
