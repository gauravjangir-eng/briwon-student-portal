import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { previewExamAttempts } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "My exams" };

export default async function MyExamsPage() {
  const user = await requireViewer("student");
  const supabase = await createClient();
  // Admin preview: RLS shows an admin every exam, so keep to this student's batches and read their attempts.
  const scope = await previewScope(user);
  let eq = supabase.from("exams").select("id, title, opens_at, closes_at, duration_min, max_attempts, status, modules(title)").neq("status", "draft").order("opens_at", { ascending: false }).limit(100);
  if (scope) eq = eq.in("batch_id", scope.batchIds);
  const [{ data: exams }, { data: attempts }] = await Promise.all([
    eq,
    scope ? previewExamAttempts(supabase, user.studentId!) : supabase.rpc("my_exam_attempts"),
  ]);
  const now = Date.now();
  return (
    <>
      <PageHeader title="My exams" description="Online tests for your batch. The timer starts when you press Start and is kept by the server." />
      {!exams?.length ? <Card><EmptyState icon={FileQuestion} title="No exams yet" description="Exams appear here when your mentor publishes them." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {exams.map((e) => {
            const mine = (attempts ?? []).filter((a) => a.exam_id === e.id);
            const open = e.status === "published" && new Date(e.opens_at).getTime() <= now && new Date(e.closes_at).getTime() > now;
            const inProgress = mine.some((a) => a.status === "in_progress");
            const best = mine.filter((a) => a.results_visible).sort((x, y) => Number(y.total_score) - Number(x.total_score))[0];
            const state = inProgress ? <Badge tone="amber">In progress</Badge> : best ? <Badge tone={best.passed ? "green" : "red"}>{best.total_score} / {best.max_score} · {best.passed ? "Passed" : "Not passed"}</Badge>
              : mine.length ? <Badge tone="violet">Submitted · waiting for marks</Badge> : open ? <Badge tone="blue">Open now</Badge> : new Date(e.opens_at).getTime() > now ? <Badge>Upcoming</Badge> : <Badge>Closed</Badge>;
            return (
              <Link key={e.id} href={`/student/exams/${e.id}`} className="block">
                <Card className="h-full transition hover:shadow-md">
                  <CardBody>
                    <div className="flex flex-wrap items-center gap-2">{state}<span className="text-xs text-muted">{e.modules?.title ?? "Course test"}</span></div>
                    <h2 className="mt-2 text-lg font-bold">{e.title}</h2>
                    <p className="mt-1 text-sm text-muted">{e.duration_min} min · {mine.length} of {e.max_attempts} attempt(s) used</p>
                    <p className="text-xs text-muted">{formatDateTime(e.opens_at)} → {formatDateTime(e.closes_at)}</p>
                  </CardBody>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <div className="mt-4"><InfoNote>Your answers save automatically. If time runs out, the exam is submitted for you with the answers saved so far.</InfoNote></div>
    </>
  );
}
