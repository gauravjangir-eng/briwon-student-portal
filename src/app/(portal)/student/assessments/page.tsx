import { FileText } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDate, humanize, todayInAcademy } from "@/lib/utils";

export const metadata = { title: "My assessments" };

export default async function MyAssessments() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const en = await currentEnrollment(supabase, user.studentId);
  if (!en) return <><PageHeader title="Assessments" /><Card><EmptyState title="No active enrollment" /></Card></>;
  const [{ data: list }, { data: results }] = await Promise.all([
    supabase.from("assessments").select("*, trainers(full_name)").eq("batch_id", en.batch_id).order("assessment_date"),
    supabase.from("assessment_results").select("*").eq("student_id", user.studentId),
  ]);
  const by = new Map((results ?? []).map((r) => [r.assessment_id, r]));
  // Upcoming: scheduled, not graded yet and not in the past. Everything else is listed under results.
  const today = todayInAcademy();
  const upcoming = (list ?? []).filter((a) => a.status === "scheduled" && !by.has(a.id) && a.assessment_date >= today);
  const done = (list ?? []).filter((a) => !upcoming.includes(a)).reverse();
  return (
    <>
      <PageHeader title="My assessments" description="Schedule and results. The final assessment needs at least 60% for your certificate." />
      {upcoming.length > 0 && (
        <Card className="mb-6">
          <CardHeader title="Upcoming" />
          <CardBody className="space-y-3">
            {upcoming.map((a) => (
              <div key={a.id} className="rounded-xl border border-line p-3 text-sm">
                <p className="font-medium">{a.title}<Badge tone={a.is_final ? "violet" : "gray"} className="ml-2">{humanize(a.assessment_type)}</Badge></p>
                <p className="text-xs text-muted">{formatDate(a.assessment_date)} · {a.max_marks} marks · pass {a.pass_pct}%{a.trainers?.full_name && ` · ${a.trainers.full_name}`}</p>
                {a.description && <p className="mt-1 whitespace-pre-wrap">{a.description}</p>}
                {a.instructions && <p className="mt-1 whitespace-pre-wrap text-muted">{a.instructions}</p>}
              </div>
            ))}
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="Results" />
        {!done.length ? <EmptyState icon={FileText} title={list?.length ? "No results yet" : "No assessments scheduled"} /> : (
          <Table>
            <THead><TR><TH>Assessment</TH><TH>Date</TH><TH>Trainer</TH><TH>Score</TH><TH>Result</TH><TH>Feedback</TH></TR></THead>
            <TBody>
              {done.map((a) => {
                const r = by.get(a.id);
                const p = r ? (Number(r.score) * 100) / Number(a.max_marks) : null;
                return (
                  <TR key={a.id}>
                    <TD className="font-medium">{a.title}{a.status === "cancelled" && <Badge tone="gray" className="ml-2">Cancelled</Badge>}<Badge tone={a.is_final ? "violet" : "gray"} className="ml-2">{humanize(a.assessment_type)}</Badge></TD>
                    <TD className="whitespace-nowrap">{formatDate(a.assessment_date)}</TD>
                    <TD className="text-sm">{a.trainers?.full_name ?? "—"}</TD>
                    <TD>{r ? `${r.score}/${a.max_marks}` : "—"}</TD>
                    <TD>{p === null ? <span className="text-xs text-muted">Pending</span> : <Badge tone={p >= Number(a.pass_pct) ? "green" : "red"}>{p >= Number(a.pass_pct) ? "Pass" : "Fail"} · {p.toFixed(0)}%</Badge>}</TD>
                    <TD className="max-w-xs text-sm text-muted">{r?.feedback ?? ""}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
