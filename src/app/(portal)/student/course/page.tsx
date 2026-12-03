import { BookOpen, ExternalLink } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/utils";

export const metadata = { title: "My course" };

export default async function MyCourse() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const en = await currentEnrollment(supabase, user.studentId);
  if (!en) return <><PageHeader title="My course" /><Card><EmptyState title="No active enrollment" /></Card></>;
  const [{ data: course }, { data: modules }] = await Promise.all([
    supabase.from("courses").select("name, code, description, duration_weeks, learning_objectives").eq("id", en.course_id).single(),
    supabase.from("modules").select("id, title, description, position, module_resources(id, title, url, kind)").eq("course_id", en.course_id)
      .order("position").order("created_at", { referencedTable: "module_resources" }),
  ]);

  return (
    <>
      <PageHeader title={course?.name ?? "My course"} description={<>{en.batches?.code} · {course?.duration_weeks} weeks</>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Modules" description="Taught in this order, with learning resources" />
          {!modules?.length ? <EmptyState icon={BookOpen} title="Modules will appear here" /> : (
            <ol className="divide-y divide-line">
              {modules.map((m) => (
                <li key={m.id} className="flex gap-4 px-5 py-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-sm font-bold text-brand-700">{m.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.title}</p>
                    {m.description && <p className="text-sm text-muted">{m.description}</p>}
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
              ))}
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
