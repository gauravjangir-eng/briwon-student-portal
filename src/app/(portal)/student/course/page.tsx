import Link from "next/link";
import { BookOpen, CheckCircle2, Circle, ExternalLink, PlayCircle } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { courseProgress } from "@/lib/lms";
import { humanize } from "@/lib/utils";

export const metadata = { title: "My course" };

export default async function MyCourse() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const en = await currentEnrollment(supabase, user.studentId);
  if (!en) return <><PageHeader title="My course" /><Card><EmptyState title="No active enrollment" description="Your course appears here once the academy enrolls you in a batch." /></Card></>;
  const [{ data: course }, { data: modules }, { data: done }] = await Promise.all([
    supabase.from("courses").select("name, code, description, duration_weeks, learning_objectives").eq("id", en.course_id).single(),
    // Only published lessons, also when an admin previews this panel (admins can read drafts).
    supabase.from("modules").select("id, title, description, position, module_resources(id, title, url, kind), lessons(id, title, summary, position, duration_minutes, status)")
      .eq("course_id", en.course_id).eq("lessons.status", "published")
      .order("position").order("created_at", { referencedTable: "module_resources" }).order("position", { referencedTable: "lessons" }),
    supabase.from("lesson_progress").select("lesson_id").eq("student_id", user.studentId),
  ]);
  const doneIds = new Set((done ?? []).map((d) => d.lesson_id));
  const progress = courseProgress(modules ?? [], doneIds);

  return (
    <>
      <PageHeader title={course?.name ?? "My course"} description={<>{course?.code && <span className="font-mono">{course.code}</span>} · {en.batches?.code} · {course?.duration_weeks} weeks</>} />
      {progress.total > 0 && (
        <Card className="mb-6">
          <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Course progress</p>
              <p className="text-xs text-muted">{progress.done} of {progress.total} lessons completed</p>
              <Progress value={progress.percent} tone={progress.percent === 100 ? "green" : "brand"} className="mt-2" />
            </div>
            {progress.next ? (
              <Button asChild><Link href={`/student/course/lessons/${progress.next.id}`}><PlayCircle /> {progress.done ? "Continue" : "Start"}: {progress.next.title}</Link></Button>
            ) : <Badge tone="green">All lessons completed</Badge>}
          </CardBody>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Modules" description="Taught in this order, with lessons and learning resources" />
          {!modules?.length ? <EmptyState icon={BookOpen} title="Modules will appear here" description="Your trainer will publish course modules and lessons." /> : (
            <ol className="divide-y divide-line">
              {modules.map((m) => {
                const mp = progress.modules[m.id];
                return (
                  <li key={m.id} className="flex gap-4 px-5 py-4">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold ${mp?.complete ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>{m.position}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{m.title}</p>
                        {mp && mp.total > 0 && <Badge tone={mp.complete ? "green" : "gray"}>{mp.done}/{mp.total} lessons</Badge>}
                      </div>
                      {m.description && <p className="text-sm text-muted">{m.description}</p>}
                      {m.lessons.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {m.lessons.map((l) => (
                            <li key={l.id}>
                              <Link href={`/student/course/lessons/${l.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-brand-50/60">
                                {doneIds.has(l.id) ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Completed" /> : <Circle className="size-4 shrink-0 text-slate-300" aria-label="Not completed" />}
                                <span className="min-w-0 flex-1 truncate">{l.title}</span>
                                {l.duration_minutes && <span className="text-xs text-muted">{l.duration_minutes} min</span>}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                      {m.module_resources.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {m.module_resources.map((r) => (
                            <li key={r.id} className="flex items-center gap-2 text-sm">
                              <Badge tone="gray">{humanize(r.kind)}</Badge>
                              <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-brand-700 hover:underline">
                                <span className="truncate">{r.title}</span><ExternalLink className="size-3.5 shrink-0" />
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="What you will learn" />
            <CardBody>
              {course?.learning_objectives.length ? (
                <ul className="list-disc space-y-1 pl-5 text-sm">{course.learning_objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
              ) : <p className="text-sm text-muted">{course?.description ?? "Your trainer will share the course goals."}</p>}
            </CardBody>
          </Card>
          {course?.description && course.learning_objectives.length > 0 && <Card><CardHeader title="About the course" /><CardBody><p className="text-sm">{course.description}</p></CardBody></Card>}
        </div>
      </div>
    </>
  );
}
