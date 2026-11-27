import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveProject } from "@/lib/actions/academics";
import { isoToAcademyInput } from "@/lib/utils";

type P = { id: string; batch_id: string; kind: string; sequence: number; title: string; description: string | null; instructions: string | null; start_date: string | null; deadline: string; max_marks: number; requires_presentation: boolean; is_team: boolean; mentor_id: string | null };
type Mentor = { batch_id: string; trainer_id: string; full_name: string };

export function ProjectForm({ p, batches, mentors }: { p?: P; batches: { id: string; code: string }[]; mentors: Mentor[] }) {
  const choices = p ? mentors.filter((m) => m.batch_id === p.batch_id) : mentors;
  return (
    <ActionForm action={saveProject} resetOnSuccess={!p}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Batch" name="batch_id" required>
          <Select id="batch_id" name="batch_id" defaultValue={p?.batch_id ?? ""} disabled={!!p}>
            <option value="" disabled>Select</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </Select>
          {p && <input type="hidden" name="batch_id" value={p.batch_id} />}
        </FormField>
        <FormField label="Type" name="kind"><Select id="kind" name="kind" defaultValue={p?.kind ?? "mini"}><option value="mini">Mini-project</option><option value="capstone">Capstone</option></Select></FormField>
        <FormField label="Number" name="sequence" hint="Mini-projects 1–4"><Input id="sequence" name="sequence" type="number" min={1} defaultValue={p?.sequence ?? 1} /></FormField>
      </div>
      <FormField label="Title" name="title" required><Input id="title" name="title" defaultValue={p?.title} /></FormField>
      <FormField label="Description" name="description"><Textarea id="description" name="description" defaultValue={p?.description ?? ""} className="min-h-16" /></FormField>
      <FormField label="Submission instructions" name="instructions" hint="What to hand in and how (repository, demo link, slides…)"><Textarea id="instructions" name="instructions" defaultValue={p?.instructions ?? ""} /></FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Start date" name="start_date"><Input id="start_date" name="start_date" type="date" defaultValue={p?.start_date ?? ""} /></FormField>
        <FormField label="Deadline (IST)" name="deadline" required><Input id="deadline" name="deadline" type="datetime-local" defaultValue={p ? isoToAcademyInput(p.deadline) : ""} /></FormField>
        <FormField label="Maximum marks" name="max_marks" required><Input id="max_marks" name="max_marks" type="number" min={1} defaultValue={p?.max_marks ?? 100} /></FormField>
      </div>
      <FormField label="Mentor" name="mentor_id" hint="A trainer assigned to the batch">
        <Select id="mentor_id" name="mentor_id" defaultValue={p?.mentor_id ?? ""}>
          <option value="">Batch trainer (no named mentor)</option>
          {choices.map((m) => <option key={`${m.batch_id}:${m.trainer_id}`} value={m.trainer_id}>{m.full_name}{p ? "" : ` (${batches.find((b) => b.id === m.batch_id)?.code ?? ""})`}</option>)}
        </Select>
      </FormField>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_team" defaultChecked={p?.is_team ?? false} className="size-4 accent-brand-700" /> Team project (set up teams on the project page; one member submits for the team)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requires_presentation" defaultChecked={p?.requires_presentation ?? false} className="size-4 accent-brand-700" /> Requires a presentation (always on for capstones)</label>
      <div className="flex justify-end"><SubmitButton>{p ? "Save project" : "Create project"}</SubmitButton></div>
    </ActionForm>
  );
}
