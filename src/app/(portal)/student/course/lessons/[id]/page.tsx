import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ExternalLink, FileText, PlayCircle } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { setLessonDone } from "@/lib/actions/lessons";
import { embeddableVideo } from "@/lib/lms";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Lesson" };

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStudentPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const en = await currentEnrollment(supabase, user.studentId);
  if (!en) notFound();
  // RLS limits students to published lessons of their own courses; the filters keep an admin preview to the same view.
  const { data: lesson } = await supabase.from("lessons")
    .select("id, title, summary, content, video_url, resource_url, duration_minutes, position, status, module_id, modules!inner(id, title, position, course_id)")
    .eq("id", id).eq("status", "published").eq("modules.course_id", en.course_id).maybeSingle();
  // A notification can still point to a lesson that was later removed or moved back to draft.
  if (!lesson) return (
    <>
      <PageHeader back={{ href: "/student/course", label: "My course" }} title="Lesson not available" />
      <Card><EmptyState icon={BookOpen} title="This lesson is not available right now" description="It may have been removed or is being updated by the academy. Open My course to see the current lessons."
        action={<Button asChild><Link href="/student/course">Go to My course</Link></Button>} /></Card>
    </>
  );

  const [{ data: siblings }, { data: done }] = await Promise.all([
    supabase.from("lessons").select("id, title, position, modules!inner(position, course_id)").eq("status", "published").eq("modules.course_id", en.course_id),
    supabase.from("lesson_progress").select("completed_at").eq("student_id", user.studentId).eq("lesson_id", id).maybeSingle(),
  ]);
  const ordered = (siblings ?? []).sort((a, b) => a.modules.position - b.modules.position || a.position - b.position);
  const idx = ordered.findIndex((l) => l.id === id);
  const prev = idx > 0 ? ordered[idx - 1] : null;
  const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;
  const embed = embeddableVideo(lesson.video_url);

  return (
    <>
      <PageHeader back={{ href: "/student/course", label: "My course" }} title={lesson.title}
        description={<>Module {lesson.modules.position}: {lesson.modules.title}{lesson.duration_minutes ? ` · ${lesson.duration_minutes} min` : ""}</>}
        actions={done ? <Badge tone="green"><CheckCircle2 className="size-3.5" /> Completed {formatDateTime(done.completed_at)}</Badge> : undefined} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {lesson.video_url && (
            <Card>
              {embed ? (
                <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
                  <iframe src={embed} title={lesson.title} className="size-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
                </div>
              ) : (
                <CardBody>
                  <a href={lesson.video_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-brand-700 hover:underline"><PlayCircle className="size-5" /> Watch the lesson video <ExternalLink className="size-3.5" /></a>
                </CardBody>
              )}
            </Card>
          )}
          <Card>
            <CardHeader title="Lesson notes" />
            <CardBody>
              {lesson.summary && <p className="mb-3 text-sm font-medium">{lesson.summary}</p>}
              {lesson.content ? <div className="whitespace-pre-wrap text-sm leading-relaxed">{lesson.content}</div>
                : <p className="text-sm text-muted">No written notes for this lesson. Use the video or material link.</p>}
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          {lesson.resource_url && (
            <Card>
              <CardHeader title="Learning material" />
              <CardBody>
                <a href={lesson.resource_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-brand-700 hover:underline"><FileText className="size-4" /> Open material <ExternalLink className="size-3.5" /></a>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Your progress" />
            <CardBody className="space-y-3">
              {user.preview ? <InfoNote>Preview: only the student can mark lessons complete.</InfoNote> : (
                <ActionForm action={setLessonDone}>
                  <input type="hidden" name="lesson_id" value={lesson.id} />
                  <input type="hidden" name="done" value={done ? "0" : "1"} />
                  <SubmitButton variant={done ? "outline" : "primary"} className="w-full">{done ? "Mark as not completed" : <><CheckCircle2 /> Mark as completed</>}</SubmitButton>
                </ActionForm>
              )}
              <div className="flex gap-2">
                {prev && <Button asChild variant="outline" size="sm" className="flex-1"><Link href={`/student/course/lessons/${prev.id}`}><ArrowLeft /> Previous</Link></Button>}
                {next && <Button asChild variant="outline" size="sm" className="flex-1"><Link href={`/student/course/lessons/${next.id}`}>Next <ArrowRight /></Link></Button>}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
