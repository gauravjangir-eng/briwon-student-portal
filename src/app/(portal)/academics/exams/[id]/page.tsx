import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Select } from "@/components/ui/input";
import { addExamQuestion, releaseResults, removeExamQuestion, setExamStatus } from "@/lib/actions/exams";
import { formatDateTime, humanize } from "@/lib/utils";
import { ExamForm } from "../exam-form";

export const metadata = { title: "Exam" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("admin", "trainer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: e } = await supabase.from("exams").select("*, batches(code, course_id), modules(title)").eq("id", id).maybeSingle();
  if (!e) notFound();
  const [{ data: paper }, { data: attempts }, { data: bank }, batches, { data: modules }] = await Promise.all([
    supabase.from("exam_paper").select("question_id, marks, position, exam_questions_bank(kind, prompt)").eq("exam_id", id).order("position"),
    supabase.from("exam_attempts").select("id, attempt_no, status, auto_submitted, started_at, submitted_at, total_score, max_score, students(full_name, student_code)").eq("exam_id", id).order("started_at", { ascending: false }),
    supabase.from("exam_questions_bank").select("id, kind, prompt, marks").eq("course_id", e.batches!.course_id).eq("status", "approved").order("created_at", { ascending: false }).limit(300),
    batchOptions(supabase, user),
    supabase.from("modules").select("id, title").eq("course_id", e.batches!.course_id).order("position"),
  ]);
  const used = new Set((paper ?? []).map((p) => p.question_id));
  const available = (bank ?? []).filter((q) => !used.has(q.id));
  const locked = !!attempts?.length;
  const total = (paper ?? []).reduce((s, p) => s + Number(p.marks), 0);
  const toMark = (attempts ?? []).filter((a) => a.status === "submitted").length;

  return (
    <>
      <PageHeader back={{ href: "/academics/exams", label: "Online exams" }} title={e.title}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={e.status} />{e.batches?.code} · {e.modules?.title ?? "Course test"} · {e.duration_min} min · {total} marks</span>}
        actions={<>
          <Dialog wide title="Edit exam" trigger={<Button variant="outline"><Pencil /> Edit</Button>}><ExamForm batches={batches} modules={modules ?? []} exam={e} locked={locked} /></Dialog>
          {e.status === "draft" && <ConfirmAction action={setExamStatus} fields={{ id: e.id, status: "published" }} size="md" variant="primary" label="Publish" confirmLabel="Publish" title="Publish this exam?" description="Students of the batch are notified and can start it when it opens." />}
          {e.status === "published" && <ConfirmAction action={setExamStatus} fields={{ id: e.id, status: "closed" }} size="md" label="Close exam" title="Close this exam?" description="No new attempts can start. Attempts in progress still finish at their deadline." />}
          {e.results_mode === "manual" && !e.results_released_at && !!attempts?.length && <ConfirmAction action={releaseResults} fields={{ id: e.id }} size="md" variant="primary" label="Release results" confirmLabel="Release" title="Release results to students?" description="Every marked attempt becomes visible to its student. All written answers must be marked first." />}
        </>} />
      {locked && <div className="mb-4"><InfoNote tone="amber">Students have started this exam, so its questions, duration and opening time are locked. You can still extend the closing time.</InfoNote></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={`Questions (${paper?.length ?? 0})`} action={!locked && (
            <Dialog wide title="Add a question from the bank" trigger={<Button size="sm">Add question</Button>}>
              {!available.length ? <p className="text-sm text-muted">No more approved questions for this course. <Link href="/academics/exams/bank" className="text-brand-700 hover:underline">Open the question bank</Link>.</p> : (
                <ActionForm action={addExamQuestion} resetOnSuccess onSuccessClose={false}>
                  <input type="hidden" name="exam_id" value={e.id} />
                  <FormField label="Question" name="question_id" required>
                    <Select id="question_id" name="question_id" defaultValue=""><option value="" disabled>Choose…</option>{available.map((q) => <option key={q.id} value={q.id}>[{q.kind === "mcq" ? "MCQ" : "Written"} · {q.marks}] {q.prompt.slice(0, 90)}</option>)}</Select>
                  </FormField>
                  <div className="flex justify-end"><SubmitButton>Add</SubmitButton></div>
                </ActionForm>
              )}
            </Dialog>
          )} />
          {!paper?.length ? <EmptyState title="No questions yet" description="Add approved questions from the bank." /> : (
            <ol className="divide-y divide-line">
              {paper.map((p, i) => (
                <li key={p.question_id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                  <span><b>{i + 1}.</b> {p.exam_questions_bank?.prompt} <Badge tone={p.exam_questions_bank?.kind === "mcq" ? "blue" : "violet"} className="ml-1">{p.exam_questions_bank?.kind === "mcq" ? "MCQ" : "Written"}</Badge> <span className="text-muted">{p.marks} marks</span></span>
                  {!locked && <ConfirmAction action={removeExamQuestion} fields={{ exam_id: e.id, question_id: p.question_id }} label={<Trash2 className="size-4" />} size="icon" variant="ghost" title="Remove this question?" confirmVariant="danger" confirmLabel="Remove" />}
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card>
          <CardHeader title="Settings" />
          <CardBody>
            <DescriptionList cols={1} items={[
              ["Opens", formatDateTime(e.opens_at)], ["Closes", formatDateTime(e.closes_at)], ["Attempts allowed", e.max_attempts], ["Pass mark", `${e.pass_pct}%`],
              ["Order", e.shuffle_questions ? "Shuffled per student" : "Fixed"], ["Results", e.results_mode === "auto" ? "Shown when marked" : e.results_released_at ? `Released ${formatDateTime(e.results_released_at)}` : "Waiting for release"],
            ]} />
            {e.instructions && <p className="mt-3 whitespace-pre-wrap text-sm">{e.instructions}</p>}
          </CardBody>
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader title={`Attempts (${attempts?.length ?? 0})`} description={toMark ? `${toMark} waiting for written-answer marks` : undefined} />
        {!attempts?.length ? <EmptyState title="No attempts yet" /> : (
          <Table>
            <THead><TR><TH>Student</TH><TH>Attempt</TH><TH>Started</TH><TH>Submitted</TH><TH>Score</TH><TH>Status</TH></TR></THead>
            <TBody>
              {attempts.map((a) => (
                <TR key={a.id}>
                  <TD><Link href={`/academics/exams/attempts/${a.id}`} className="font-medium text-brand-700 hover:underline">{a.students?.full_name}</Link><span className="block text-xs text-muted">{a.students?.student_code}</span></TD>
                  <TD>#{a.attempt_no}</TD>
                  <TD className="whitespace-nowrap text-xs">{formatDateTime(a.started_at)}</TD>
                  <TD className="whitespace-nowrap text-xs">{a.submitted_at ? formatDateTime(a.submitted_at) : "—"}{a.auto_submitted && <Badge tone="amber" className="ml-1">Time ran out</Badge>}</TD>
                  <TD>{a.total_score != null ? `${a.total_score} / ${a.max_score}` : "—"}</TD>
                  <TD>{a.status === "submitted" ? <Badge tone="amber">Needs marking</Badge> : <StatusBadge status={a.status === "evaluated" ? "completed" : a.status} />}{a.status === "in_progress" && <span className="sr-only">{humanize(a.status)}</span>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
