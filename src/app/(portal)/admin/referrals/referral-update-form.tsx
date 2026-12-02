import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Select, Textarea } from "@/components/ui/input";
import { updateReferral } from "@/lib/actions/referrals";
import { REFERRAL_STATUSES } from "@/lib/validation";
import { humanize } from "@/lib/utils";

export function ReferralUpdateForm({ id, status, note }: { id: string; status: string; note: string | null }) {
  return (
    <ActionForm action={updateReferral}>
      <input type="hidden" name="id" value={id} />
      <FormField label="Status" name="status" required>
        <Select id="status" name="status" defaultValue={status}>
          {REFERRAL_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
      </FormField>
      <FormField label="Note (only admins see this)" name="admin_note">
        <Textarea id="admin_note" name="admin_note" defaultValue={note ?? ""} maxLength={1000} className="min-h-20" />
      </FormField>
      <p className="text-xs text-muted">The student is notified when you mark their referral as contacted or joined.</p>
      <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
    </ActionForm>
  );
}
