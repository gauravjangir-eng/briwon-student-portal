import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { createTicket } from "@/lib/actions/support";
import { TICKET_CATEGORIES } from "@/lib/erp-validation";
import { humanize } from "@/lib/utils";

export function TicketForm({ staff }: { staff: boolean }) {
  return (
    <ActionForm action={createTicket} resetOnSuccess>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Category" name="category" required>
          <Select id="category" name="category" defaultValue=""><option value="" disabled>Choose…</option>{TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>
        </FormField>
        <FormField label="Priority" name="priority">
          <Select id="priority" name="priority" defaultValue="normal"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>{staff && <option value="urgent">Urgent</option>}</Select>
        </FormField>
      </div>
      <FormField label="Subject" name="subject" required><Input id="subject" name="subject" maxLength={150} placeholder="Short summary" /></FormField>
      <FormField label="Describe the problem" name="description" required hint="Do not share passwords or OTPs."><Textarea id="description" name="description" className="min-h-32" maxLength={5000} /></FormField>
      <div className="flex justify-end"><SubmitButton>Create ticket</SubmitButton></div>
    </ActionForm>
  );
}
