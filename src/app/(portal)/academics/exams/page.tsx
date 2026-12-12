import Link from "next/link";
import { FileQuestion, Library, Plus } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { formatDateTime } from "@/lib/utils";
import { ExamForm } from "./exam-form";

export const metadata = { title: "Online exams" };

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  const user = await requireViewer("admin", "trainer");
  const sp = await searchParams;
  const supabase = await createClient();
  const batches = await batchOptions(supabase, user);
  let q = supabase.from("exams").select("id, title, status, opens_at, closes_at, duration_min, results_mode, results_released_at, batches(code), modules(title), exam_paper(count), exam_attempts(count)").order("opens_at", { ascending: false }).limit(100);
  if (sp.batch) q = q.eq("batch_id", sp.batch);
  const scope = await previewScope(user); // admin preview of a mentor: their batches only
  if (scope) q = q.in("batch_id", scope.batchIds);
  const [{ data: exams }, { data: pending }] = await Promise.all([q, supabase.from("exam_attempts").select("exam_id").eq("status", "submitted")]);
  const toGrade = (id: string) => (pending ?? []).filter((p) => p.exam_id === id).length;
  const courseIds = [...new Set(batches.map((b) => b.course_id))];
  const { data: modules } = courseIds.length ? await supabase.from("modules").select("id, title").in("course_id", courseIds).order("position") : { data: [] };
  return (
    <>
      <PageHeader title="Online exams" description="Timed course and module tests. MCQ answers are marked automatically; you mark written answers."
        actions={<>
          <Button asChild variant="outline"><Link href="/academics/exams/bank"><Library /> Question bank</Link></Button>
          <Dialog wide title="New exam" trigger={<Button><Plus /> New exam</Button>}><ExamForm batches={batches} modules={modules ?? []} /></Dialog>
        </>} />
      <Card>
        <FilterBar values={sp} placeholder="(filter by batch)" filters={[{ name: "batch", label: "Batch", options: batches.map((b) => ({ value: b.id, label: b.code })) }]} />
        {!exams?.length ? <EmptyState icon={FileQuestion} title="No exams yet" description="Add questions to the bank, then create an exam." /> : (
          <Table>
            <THead><TR><TH>Exam</TH><TH>Batch</TH><TH>Window</TH><TH>Questions</TH><TH>Attempts</TH><TH>To mark</TH><TH>Status</TH></TR></THead>
            <TBody>
              {exams.map((e) => (
                <TR key={e.id}>
                  <TD><Link href={`/academics/exams/${e.id}`} className="font-medium text-brand-700 hover:underline">{e.title}</Link><span className="block text-xs text-muted">{e.modules?.title ?? "Course test"} · {e.duration_min} min</span></TD>
                  <TD>{e.batches?.code}</TD>
                  <TD className="whitespace-nowrap text-xs">{formatDateTime(e.opens_at)}<br />→ {formatDateTime(e.closes_at)}</TD>
                  <TD>{(e.exam_paper as unknown as { count: number }[])[0]?.count ?? 0}</TD>
                  <TD>{(e.exam_attempts as unknown as { count: number }[])[0]?.count ?? 0}</TD>
                  <TD>{toGrade(e.id) || "—"}</TD>
                  <TD><StatusBadge status={e.status} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <div className="mt-4"><InfoNote>Timing and submissions are checked by the server: an attempt cannot be saved after its deadline, and attempts left open are submitted automatically. The portal does not do proctoring or detect cheating.</InfoNote></div>
    </>
  );
}
