import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, Dialog, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { saveResults } from "@/lib/actions/academics";
import { formatDate, formatDateTime, humanize } from "@/lib/utils";
import { AssessmentForm } from "../assessment-form";

export const metadata = { title: "Assessment results" };

export default async function AssessmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("admin", "trainer");
  const { id } = await params;
  const supabase = await createClient();
  const { data: a } = await supabase.from("assessments").select("*, batches(code)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [{ data: roster }, { data: results }, batches] = await Promise.all([
    supabase.from("enrollments").select("students(id, full_name, student_code)").eq("batch_id", a.batch_id).in("status", ["active", "completed"]),
    supabase.from("assessment_results").select("*").eq("assessment_id", id),
    batchOptions(supabase, user),
  ]);
  const { data: history } = await supabase.from("assessment_result_history").select("id, student_id, score, feedback, recorded_at").eq("assessment_id", id).order("recorded_at", { ascending: false }).limit(200);
  const by = new Map((results ?? []).map((r) => [r.student_id, r]));
  const students = (roster ?? []).map((r) => r.students!).filter(Boolean).sort((x, y) => x.full_name.localeCompare(y.full_name));
  return (
    <>
      <PageHeader back={{ href: "/academics/assessments", label: "Assessments" }} title={a.title}
        description={<>{a.batches?.code} · {formatDate(a.assessment_date)} · max {a.max_marks} · pass {a.pass_pct}% <Badge tone={a.is_final ? "violet" : "gray"}>{humanize(a.assessment_type)}</Badge> <StatusBadge status={a.status} /></>}
        actions={<Dialog title="Edit assessment" trigger={<Button variant="outline"><Pencil /> Edit</Button>}><AssessmentForm a={a} batches={batches} defaultPass={Number(a.pass_pct)} /></Dialog>} />
      {(a.description || a.instructions) && (
        <Card className="mb-6"><CardBody className="space-y-3 text-sm">
          {a.description && <p className="whitespace-pre-wrap">{a.description}</p>}
          {a.instructions && <div><p className="text-xs font-semibold uppercase text-muted">Instructions for students</p><p className="whitespace-pre-wrap">{a.instructions}</p></div>}
        </CardBody></Card>
      )}
      <Card>
        <CardHeader title="Results" description={a.status === "cancelled" ? "This assessment was cancelled, so it cannot be graded." : `Enter scores (0–${a.max_marks}) and feedback, then save. Students are notified.`} />
        {!students.length ? <EmptyState title="No students" /> : (
          <ActionForm action={saveResults} onSuccessClose={false}>
            <input type="hidden" name="assessment_id" value={a.id} />
            <Table>
              <THead><TR><TH>Student</TH><TH className="w-32">Score</TH><TH>Result</TH><TH>Feedback</TH></TR></THead>
              <TBody>
                {students.map((st) => {
                  const r = by.get(st.id);
                  const pctV = r ? (Number(r.score) * 100) / Number(a.max_marks) : null;
                  return (
                    <TR key={st.id}>
                      <TD><p className="font-medium">{st.full_name}</p><p className="text-xs text-muted">{st.student_code}</p></TD>
                      <TD><Input name={`score:${st.id}`} type="number" min={0} max={a.max_marks} step="0.5" defaultValue={r?.score ?? ""} aria-label={`Score for ${st.full_name}`} /></TD>
                      <TD>{pctV === null ? "—" : <Badge tone={pctV >= Number(a.pass_pct) ? "green" : "red"}>{pctV >= Number(a.pass_pct) ? "Pass" : "Fail"} · {pctV.toFixed(0)}%</Badge>}</TD>
                      <TD><Input name={`feedback:${st.id}`} defaultValue={r?.feedback ?? ""} aria-label={`Feedback for ${st.full_name}`} /></TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <CardBody className="flex justify-end border-t border-line"><SubmitButton>Save results</SubmitButton></CardBody>
          </ActionForm>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Grading history" description="Every score and feedback change is kept." />
        {!history?.length ? <EmptyState title="No grades yet" /> : (
          <Table>
            <THead><TR><TH>When</TH><TH>Student</TH><TH>Score</TH><TH>Feedback</TH></TR></THead>
            <TBody>
              {history.map((h) => (
                <TR key={h.id}>
                  <TD className="whitespace-nowrap text-xs">{formatDateTime(h.recorded_at)}</TD>
                  <TD className="text-sm">{students.find((st) => st.id === h.student_id)?.full_name ?? "Former student"}</TD>
                  <TD>{h.score}/{a.max_marks}</TD>
                  <TD className="max-w-64 truncate text-xs">{h.feedback ?? "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
