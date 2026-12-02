"use client";
import { useState } from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { AccessPanel, accessFrom, type AccessShareData } from "@/components/access-panel";
import { Input } from "@/components/ui/input";
import { createMentor } from "@/lib/actions/users";

type BatchOpt = { id: string; code: string; name: string; status: string; courses: { name: string } | null };

/** New mentor: the Mentor ID (BRI-M-YYYY-NNNN) is assigned by the database. Courses follow from the chosen batches. */
export function MentorForm({ batches, canInvite }: { batches: BatchOpt[]; canInvite: boolean }) {
  const open = batches.filter((b) => b.status === "active" || b.status === "planned");
  // After saving with "send access", the dialog stays open to show the WhatsApp / email message.
  const [sent, setSent] = useState<AccessShareData | null>(null);
  if (sent) {
    return (
      <div className="space-y-4">
        <AccessPanel access={sent} />
        <div className="flex justify-end"><Button variant="outline" onClick={() => setSent(null)}>Add another mentor</Button></div>
      </div>
    );
  }
  return (
    <ActionForm action={createMentor} resetOnSuccess onSuccessClose={false} onSuccess={(s) => {
      setSent(accessFrom(s));
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" name="full_name" required><Input id="full_name" name="full_name" maxLength={120} /></FormField>
        <FormField label="Email" name="email" required><Input id="email" name="email" type="email" /></FormField>
        <FormField label="Phone (WhatsApp)" name="phone" hint="The access message can be sent to this number on WhatsApp."><Input id="phone" name="phone" inputMode="tel" placeholder="98765 43210" /></FormField>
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
            Give access now: email + WhatsApp message (&quot;aapko access diya gaya hai&quot;)
          </label>
        ) : <span className="text-xs text-muted">Invitations need SUPABASE_SERVICE_ROLE_KEY on the server.</span>}
        <SubmitButton pendingText="Creating…">Create mentor</SubmitButton>
      </div>
    </ActionForm>
  );
}
