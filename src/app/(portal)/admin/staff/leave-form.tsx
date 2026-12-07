import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { requestLeave } from "@/lib/actions/staff";
import { LEAVE_KINDS } from "@/lib/erp-validation";
import { humanize, todayInAcademy } from "@/lib/utils";

export function LeaveForm({ mentors }: { mentors?: { id: string; full_name: string }[] }) {
  return (
    <ActionForm action={requestLeave} resetOnSuccess>
      {mentors && (
        <FormField label="Mentor" name="trainer_id" required>
          <Select id="trainer_id" name="trainer_id" defaultValue=""><option value="" disabled>Choose…</option>{mentors.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</Select>
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Type" name="kind" required><Select id="kind" name="kind" defaultValue="casual">{LEAVE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></FormField>
        <FormField label="From" name="start_date" required><Input id="start_date" name="start_date" type="date" defaultValue={todayInAcademy()} /></FormField>
        <FormField label="To" name="end_date" required><Input id="end_date" name="end_date" type="date" defaultValue={todayInAcademy()} /></FormField>
      </div>
      <FormField label="Reason" name="reason" required><Textarea id="reason" name="reason" maxLength={1000} /></FormField>
      <div className="flex justify-end"><SubmitButton>{mentors ? "Record approved leave" : "Send request"}</SubmitButton></div>
    </ActionForm>
  );
}
