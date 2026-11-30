"use client";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { createMentor } from "@/lib/actions/users";

type BatchOpt = { id: string; code: string; name: string; status: string; courses: { name: string } | null };

/** New mentor: the Mentor ID (BRI-M-YYYY-NNNN) is assigned by the database. Courses follow from the chosen batches. */
export function MentorForm({ batches, canInvite }: { batches: BatchOpt[]; canInvite: boolean }) {
  const open = batches.filter((b) => b.status === "active" || b.status === "planned");
  return (
    <ActionForm action={createMentor} resetOnSuccess>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" name="full_name" required><Input id="full_name" name="full_name" maxLength={120} /></FormField>
        <FormField label="Email" name="email" required><Input id="email" name="email" type="email" /></FormField>
        <FormField label="Phone" name="phone"><Input id="phone" name="phone" inputMode="tel" /></FormField>
        <FormField label="Specialization" name="specialization"><Input id="specialization" name="specialization" maxLength={120} /></FormField>
      </div>
      <FormField label="Assign to batches" name="batch_ids" hint="The mentor can only see these batches and their students. Each batch belongs to one course.">
        {open.length ? (
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line p-2">
            {open.map((b) => (
              <label key={b.id} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
                <input type="checkbox" name="batch_ids[]" value={b.id} className="size-4 accent-brand-700" />
                <span><span className="font-mono text-xs">{b.code}</span> · {b.courses?.name ?? b.name}</span>
              </label>
            ))}
          </div>
        ) : <p className="text-sm text-muted">No active or planned batches yet. You can assign batches later from the Batches page.</p>}
      </FormField>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {canInvite ? (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="send_invite" defaultChecked className="size-4 accent-brand-700" />
            Email an invitation to set their own password
          </label>
        ) : <span className="text-xs text-muted">Invitations need SUPABASE_SERVICE_ROLE_KEY on the server.</span>}
        <SubmitButton pendingText="Creating…">Create mentor</SubmitButton>
      </div>
    </ActionForm>
  );
}
