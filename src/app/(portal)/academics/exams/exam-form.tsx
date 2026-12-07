import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveExam } from "@/lib/actions/exams";
import { isoToAcademyInput, todayInAcademy } from "@/lib/utils";

type Exam = { id: string; title: string; instructions: string | null; batch_id: string; module_id: string | null; duration_min: number; opens_at: string; closes_at: string; max_attempts: number; pass_pct: number; shuffle_questions: boolean; results_mode: string };

export function ExamForm({ batches, modules, exam, locked }: { batches: { id: string; code: string }[]; modules: { id: string; title: string }[]; exam?: Exam; locked?: boolean }) {
  const o = exam ? isoToAcademyInput(exam.opens_at) : `${todayInAcademy()}T10:00`;
  const c = exam ? isoToAcademyInput(exam.closes_at) : `${todayInAcademy()}T18:00`;
  return (
    <ActionForm action={saveExam} resetOnSuccess={!exam}>
      {exam && <input type="hidden" name="id" value={exam.id} />}
      <FormField label="Title" name="title" required><Input id="title" name="title" defaultValue={exam?.title} maxLength={150} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Batch" name="batch_id" required>
          <Select id="batch_id" name="batch_id" defaultValue={exam?.batch_id ?? ""} disabled={locked}><option value="" disabled>Select a batch</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select>
          {locked && <input type="hidden" name="batch_id" value={exam!.batch_id} />}
        </FormField>
        <FormField label="Module (optional)" name="module_id" hint="Empty = course test">
          <Select id="module_id" name="module_id" defaultValue={exam?.module_id ?? ""}><option value="">Course test</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select>
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Duration (minutes)" name="duration_min" required><Input id="duration_min" name="duration_min" type="number" min={5} max={600} defaultValue={exam?.duration_min ?? 30} readOnly={locked} /></FormField>
        <FormField label="Attempts allowed" name="max_attempts"><Input id="max_attempts" name="max_attempts" type="number" min={1} max={10} defaultValue={exam?.max_attempts ?? 1} /></FormField>
        <FormField label="Pass %" name="pass_pct"><Input id="pass_pct" name="pass_pct" type="number" min={0} max={100} defaultValue={exam?.pass_pct ?? 40} /></FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <FormField label="Opens" name="open_date" required><Input id="open_date" name="open_date" type="date" defaultValue={o.slice(0, 10)} readOnly={locked} /></FormField>
        <FormField label="at" name="open_time" required><Input id="open_time" name="open_time" type="time" defaultValue={o.slice(11, 16)} readOnly={locked} /></FormField>
        <FormField label="Closes" name="close_date" required><Input id="close_date" name="close_date" type="date" defaultValue={c.slice(0, 10)} /></FormField>
        <FormField label="at" name="close_time" required><Input id="close_time" name="close_time" type="time" defaultValue={c.slice(11, 16)} /></FormField>
      </div>
      <FormField label="Results" name="results_mode">
        <Select id="results_mode" name="results_mode" defaultValue={exam?.results_mode ?? "auto"}>
          <option value="auto">Show each student their result as soon as it is marked</option>
          <option value="manual">Wait until I release results</option>
        </Select>
      </FormField>
      <FormField label="Instructions" name="instructions"><Textarea id="instructions" name="instructions" defaultValue={exam?.instructions ?? ""} maxLength={5000} /></FormField>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shuffle_questions" defaultChecked={exam?.shuffle_questions} className="size-4 accent-brand-700" /> Shuffle question order for each student</label>
      <p className="text-xs text-muted">Times are academy time (IST). The deadline of each attempt is set by the server when the student starts. No proctoring or cheating detection is used.</p>
      <div className="flex justify-end"><SubmitButton>{exam ? "Save changes" : "Create exam"}</SubmitButton></div>
    </ActionForm>
  );
}
