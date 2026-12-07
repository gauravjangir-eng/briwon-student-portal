import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveLesson } from "@/lib/actions/lessons";

export type LessonRow = {
  id: string; title: string; summary: string | null; content: string | null; video_url: string | null; resource_url: string | null;
  duration_minutes: number | null; position: number; status: string;
};

export function LessonForm({ courseId, moduleId, lesson, nextPosition }: { courseId: string; moduleId: string; lesson?: LessonRow; nextPosition?: number }) {
  return (
    <ActionForm action={saveLesson} resetOnSuccess={!lesson}>
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
      <input type="hidden" name="module_id" value={moduleId} /><input type="hidden" name="course_id" value={courseId} />
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        <FormField label="Lesson title" name="title" required><Input id="title" name="title" defaultValue={lesson?.title} /></FormField>
        <FormField label="Position" name="position" required={!!lesson} hint={lesson ? undefined : "Empty = last"}><Input id="position" name="position" type="number" min={1} defaultValue={lesson?.position ?? ""} placeholder={nextPosition ? String(nextPosition) : "Next"} /></FormField>
      </div>
      <FormField label="Short summary" name="summary"><Input id="summary" name="summary" defaultValue={lesson?.summary ?? ""} /></FormField>
      <FormField label="Lesson notes" name="content" hint="Plain text. Line breaks are kept. Only add content the academy has approved.">
        <Textarea id="content" name="content" rows={8} defaultValue={lesson?.content ?? ""} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Video link" name="video_url" hint="YouTube, Vimeo or Google Drive links play inside the portal"><Input id="video_url" name="video_url" type="url" placeholder="https://" defaultValue={lesson?.video_url ?? ""} /></FormField>
        <FormField label="Material link (PDF, slides, doc)" name="resource_url"><Input id="resource_url" name="resource_url" type="url" placeholder="https://" defaultValue={lesson?.resource_url ?? ""} /></FormField>
        <FormField label="Duration (minutes)" name="duration_minutes"><Input id="duration_minutes" name="duration_minutes" type="number" min={1} max={600} defaultValue={lesson?.duration_minutes ?? ""} /></FormField>
        <FormField label="Status" name="status" hint="Draft lessons are hidden from students">
          <Select id="status" name="status" defaultValue={lesson?.status ?? "draft"}><option value="draft">Draft (needs approval)</option><option value="published">Published</option></Select>
        </FormField>
      </div>
      <div className="flex justify-end"><SubmitButton>{lesson ? "Save lesson" : "Add lesson"}</SubmitButton></div>
    </ActionForm>
  );
}
