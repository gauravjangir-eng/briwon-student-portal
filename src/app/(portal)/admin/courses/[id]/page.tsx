import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, BookOpen, Eye, EyeOff, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { addModuleResource, deleteModule, deleteModuleResource, moveModule, saveModule } from "@/lib/actions/catalog";
import { RESOURCE_KINDS } from "@/lib/validation";
import { formatDate, humanize } from "@/lib/utils";
import { CourseForm } from "../course-form";
import { LessonForm } from "../lesson-form";
import { deleteLesson, setLessonStatus } from "@/lib/actions/lessons";
import Link from "next/link";

export const metadata = { title: "Course" };

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: c }, { data: modules }, { data: batches }] = await Promise.all([
    supabase.from("courses").select("*").eq("id", id).maybeSingle(),
    supabase.from("modules").select("*, module_resources(id, title, url, kind), lessons(id, title, summary, content, video_url, resource_url, duration_minutes, position, status)").eq("course_id", id)
      .order("position").order("created_at", { referencedTable: "module_resources" }).order("position", { referencedTable: "lessons" }),
    supabase.from("batches").select("id, code, name, start_date, status").eq("course_id", id).order("start_date", { ascending: false }),
  ]);
  if (!c) notFound();
  const nextPos = (modules?.at(-1)?.position ?? 0) + 1;

  return (
    <>
      <PageHeader back={{ href: "/admin/courses", label: "Courses" }} title={c.name} description={<><span className="font-mono">{c.code}</span> · {c.duration_weeks} weeks</>}
        actions={<Dialog wide title="Edit course" trigger={<Button variant="outline"><Pencil /> Edit course</Button>}><CourseForm c={c} /></Dialog>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Modules" description="Taught in this order"
            action={
              <Dialog title="Add module" trigger={<Button size="sm"><Plus /> Add module</Button>}>
                <ActionForm action={saveModule} resetOnSuccess>
                  <input type="hidden" name="course_id" value={c.id} />
                  <FormField label="Title" name="title" required><Input id="title" name="title" /></FormField>
                  <FormField label="Position" name="position" required><Input id="position" name="position" type="number" min={1} defaultValue={nextPos} /></FormField>
                  <FormField label="Description" name="description"><Textarea id="description" name="description" /></FormField>
                  <div className="flex justify-end"><SubmitButton>Add module</SubmitButton></div>
                </ActionForm>
              </Dialog>
            } />
          {!modules?.length ? <EmptyState title="No modules yet" description="Add modules to structure the course." /> : (
            <ol className="divide-y divide-line">
              {modules.map((m, i) => (
                <li key={m.id} className="flex flex-wrap items-start gap-3 px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-sm font-bold text-brand-700">{m.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.title}</p>{m.description && <p className="truncate text-xs text-muted">{m.description}</p>}
                    {m.module_resources.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {m.module_resources.map((r) => (
                          <li key={r.id} className="flex items-center gap-2 text-sm">
                            <Badge tone="gray">{humanize(r.kind)}</Badge>
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-brand-700 hover:underline">{r.title}</a>
                            <ConfirmAction action={deleteModuleResource} fields={{ id: r.id, course_id: c.id }} label={<X className="size-3.5" />} variant="ghost" size="icon"
                              title={`Remove "${r.title}"?`} description="Students will no longer see this resource." confirmVariant="danger" confirmLabel="Remove" />
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-2 rounded-xl border border-line">
                      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><BookOpen className="size-3.5" /> Lessons ({m.lessons.length})</p>
                        <Dialog wide title="Add lesson" description={m.title} trigger={<Button size="sm" variant="ghost"><Plus /> Add lesson</Button>}>
                          <LessonForm courseId={c.id} moduleId={m.id} nextPosition={(m.lessons.at(-1)?.position ?? 0) + 1} />
                        </Dialog>
                      </div>
                      {m.lessons.length === 0 ? <p className="px-3 py-2 text-xs text-muted">No lessons yet. Students see the module title and resources only.</p> : (
                        <ul className="divide-y divide-line">
                          {m.lessons.map((l) => (
                            <li key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                              <span className="w-6 shrink-0 text-xs text-muted">{m.position}.{l.position}</span>
                              <span className="min-w-0 flex-1 truncate">{l.title}</span>
                              <StatusBadge status={l.status} />
                              <ConfirmAction action={setLessonStatus} fields={{ id: l.id, course_id: c.id, status: l.status === "published" ? "draft" : "published" }}
                                label={l.status === "published" ? <EyeOff className="size-4" /> : <Eye className="size-4" />} variant="ghost" size="icon"
                                title={l.status === "published" ? `Hide "${l.title}"?` : `Publish "${l.title}"?`}
                                description={l.status === "published" ? "It goes back to draft and students stop seeing it. Their progress is kept." : "Students enrolled in this course will see it and get an in-app notification. Publish only approved content."}
                                confirmLabel={l.status === "published" ? "Move to draft" : "Publish"} />
                              <Dialog wide title="Edit lesson" description={m.title} trigger={<Button size="icon" variant="ghost" aria-label="Edit lesson"><Pencil /></Button>}>
                                <LessonForm courseId={c.id} moduleId={m.id} lesson={l} />
                              </Dialog>
                              <ConfirmAction action={deleteLesson} fields={{ id: l.id, course_id: c.id }} label={<Trash2 className="size-4" />} variant="ghost" size="icon"
                                title={`Remove "${l.title}"?`} description="The lesson and students' completion ticks for it are removed. Consider moving it to draft instead." confirmVariant="danger" confirmLabel="Remove" />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <Dialog title="Add learning resource" description={m.title} trigger={<Button size="sm" variant="ghost" className="mt-1 -ml-2"><Link2 /> Add resource</Button>}>
                      <ActionForm action={addModuleResource} resetOnSuccess>
                        <input type="hidden" name="module_id" value={m.id} /><input type="hidden" name="course_id" value={c.id} />
                        <FormField label="Title" name="title" required><Input id="title" name="title" placeholder="e.g. Intro to Flexbox (video)" /></FormField>
                        <FormField label="Link" name="url" required hint="Video, reading, slides, repository or tool"><Input id="url" name="url" type="url" placeholder="https://" /></FormField>
                        <FormField label="Type" name="kind"><Select id="kind" name="kind" defaultValue="link">{RESOURCE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></FormField>
                        <div className="flex justify-end"><SubmitButton>Add resource</SubmitButton></div>
                      </ActionForm>
                    </Dialog>
                  </div>
                  <div className="flex w-full items-center justify-end gap-1 sm:w-auto">
                    <ActionForm action={moveModule} successToast={false}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="course_id" value={c.id} /><input type="hidden" name="dir" value="up" /><SubmitButton size="icon" variant="ghost" disabled={i === 0} aria-label="Move up" pendingText=""><ArrowUp /></SubmitButton></ActionForm>
                    <ActionForm action={moveModule} successToast={false}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="course_id" value={c.id} /><input type="hidden" name="dir" value="down" /><SubmitButton size="icon" variant="ghost" disabled={i === modules.length - 1} aria-label="Move down" pendingText=""><ArrowDown /></SubmitButton></ActionForm>
                    <Dialog title="Edit module" trigger={<Button size="icon" variant="ghost" aria-label="Edit module"><Pencil /></Button>}>
                      <ActionForm action={saveModule}>
                        <input type="hidden" name="id" value={m.id} /><input type="hidden" name="course_id" value={c.id} /><input type="hidden" name="position" value={m.position} />
                        <FormField label="Title" name="title" required><Input id="title" name="title" defaultValue={m.title} /></FormField>
                        <FormField label="Description" name="description"><Textarea id="description" name="description" defaultValue={m.description ?? ""} /></FormField>
                        <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
                      </ActionForm>
                    </Dialog>
                    <ConfirmAction action={deleteModule} fields={{ id: m.id, course_id: c.id }} label={<Trash2 className="size-4" />} variant="ghost" size="icon"
                      title={`Remove "${m.title}"?`} description="Assignments linked to this module keep their data but lose the module tag." confirmVariant="danger" confirmLabel="Remove" />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <div className="space-y-6">
          <Card><CardHeader title="About" /><CardBody><DescriptionList cols={1} items={[["Description", c.description], ["Requirements", c.requirements], ["Status", <StatusBadge key="s" status={c.status} />]]} /></CardBody></Card>
          <Card>
            <CardHeader title="Learning objectives" description="What students will be able to do" />
            <CardBody>
              {c.learning_objectives.length ? (
                <ul className="list-disc space-y-1 pl-5 text-sm">{c.learning_objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
              ) : <p className="text-sm text-muted">None yet. Add them with Edit course.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Batches" />
            <CardBody className="space-y-2">
              {!batches?.length && <p className="text-sm text-muted">No batches yet.</p>}
              {batches?.map((b) => (
                <Link key={b.id} href={`/admin/batches/${b.id}`} className="flex items-center justify-between rounded-xl border border-line p-3 text-sm hover:bg-brand-50/50">
                  <span><span className="font-medium">{b.code}</span><span className="block text-xs text-muted">Starts {formatDate(b.start_date)}</span></span><StatusBadge status={b.status} />
                </Link>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
