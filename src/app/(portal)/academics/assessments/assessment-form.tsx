import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveAssessment } from "@/lib/actions/academics";
import { ASSESSMENT_TYPES } from "@/lib/validation";
import { humanize } from "@/lib/utils";

type A = { id: string; batch_id: string; title: string; assessment_date: string; max_marks: number; pass_pct: number; assessment_type: string; description: string | null; instructions: string | null; status: string };

export function AssessmentForm({ a, batches, defaultPass }: { a?: A; batches: { id: string; code: string }[]; defaultPass: number }) {
  return (
    <ActionForm action={saveAssessment} resetOnSuccess={!a}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <FormField label="Batch" name="batch_id" required>
        <Select id="batch_id" name="batch_id" defaultValue={a?.batch_id ?? ""} disabled={!!a}><option value="" disabled>Select</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select>
        {a && <input type="hidden" name="batch_id" value={a.batch_id} />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Title" name="title" required><Input id="title" name="title" defaultValue={a?.title ?? ""} placeholder="e.g. Module 2 quiz" /></FormField>
        <FormField label="Type" name="assessment_type" required hint="Only the final assessment counts for the certificate">
          <Select id="assessment_type" name="assessment_type" defaultValue={a?.assessment_type ?? "quiz"}>{ASSESSMENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Date" name="assessment_date" required><Input id="assessment_date" name="assessment_date" type="date" defaultValue={a?.assessment_date} /></FormField>
        <FormField label="Maximum marks" name="max_marks" required><Input id="max_marks" name="max_marks" type="number" min={1} defaultValue={a?.max_marks ?? 100} /></FormField>
        <FormField label="Pass mark (%)" name="pass_pct" required><Input id="pass_pct" name="pass_pct" type="number" min={0} max={100} defaultValue={a?.pass_pct ?? defaultPass} /></FormField>
      </div>
      <FormField label="Description" name="description"><Textarea id="description" name="description" defaultValue={a?.description ?? ""} className="min-h-16" /></FormField>
      <FormField label="Instructions for students" name="instructions"><Textarea id="instructions" name="instructions" defaultValue={a?.instructions ?? ""} className="min-h-16" /></FormField>
      {a && <FormField label="Status" name="status"><Select id="status" name="status" defaultValue={a.status}><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></Select></FormField>}
      <div className="flex justify-end"><SubmitButton>{a ? "Save" : "Schedule assessment"}</SubmitButton></div>
    </ActionForm>
  );
}
