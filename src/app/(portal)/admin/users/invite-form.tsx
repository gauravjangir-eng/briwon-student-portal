"use client";
import { useState } from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { AccessPanel, accessFrom, type AccessShareData } from "@/components/access-panel";
import { Input, Select } from "@/components/ui/input";
import { inviteUser } from "@/lib/actions/users";
import { cn } from "@/lib/utils";

type BatchOpt = { id: string; code: string; name: string; status: string; courses: { name: string } | null };
type Role = "student" | "mentor" | "admin";

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "student", label: "Student", hint: "Gets a Student ID and joins the batch you choose." },
  { value: "mentor", label: "Mentor", hint: "Gets a Mentor ID. Assign batches later from Batches." },
  { value: "admin", label: "Admin", hint: "Full access to the whole portal. Invite only trusted staff." },
];

/** Invite user: enter the email, pick the role, send. The person activates the account from the email. */
export function InviteForm({ batches, defaultRole = "student" }: { batches: BatchOpt[]; defaultRole?: Role }) {
  const open = batches.filter((b) => b.status === "active" || b.status === "planned");
  const [role, setRole] = useState<Role>(defaultRole);
  const [login, setLogin] = useState<"credentials" | "invite">("credentials");
  const [sent, setSent] = useState<AccessShareData | null>(null);
  if (sent) {
    return (
      <div className="space-y-4">
        <AccessPanel access={sent} />
        <div className="flex justify-end"><Button variant="outline" onClick={() => setSent(null)}>Invite another person</Button></div>
      </div>
    );
  }
  return (
    <ActionForm action={inviteUser} resetOnSuccess onSuccessClose={false} onSuccess={(s) => setSent(accessFrom(s))}>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Role</legend>
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((r) => (
            <label key={r.value} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold", role === r.value ? "border-brand-600 bg-brand-50 text-brand-800" : "border-line text-ink hover:bg-slate-50")}>
              <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
              {r.label}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">{ROLES.find((r) => r.value === role)?.hint}</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" name="full_name" required><Input id="full_name" name="full_name" maxLength={120} /></FormField>
        <FormField label="Email" name="email" required><Input id="email" name="email" type="email" autoComplete="off" /></FormField>
        <FormField label="Phone (WhatsApp)" name="phone" required={role === "student"} hint="The invitation can also be sent on WhatsApp."><Input id="phone" name="phone" inputMode="tel" placeholder="98765 43210" /></FormField>
        {role === "student" && (
          <FormField label="Batch" name="batch_id" required>
            <Select id="batch_id" name="batch_id" defaultValue="">
              <option value="" disabled>Choose a batch</option>
              {open.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.courses?.name ?? b.name}</option>)}
            </Select>
          </FormField>
        )}
      </div>
      {role !== "admin" ? (
        <fieldset className="space-y-2 text-sm">
          <legend className="mb-1 font-medium text-ink">Login</legend>
          {([["credentials", "Create username & password now", "Works at once. You send the login on WhatsApp; they set their own password at first sign-in."], ["invite", "Send an activation email", "They can sign in only after opening the email link."]] as const).map(([v, label, hint]) => (
            <label key={v} className="flex items-start gap-3">
              <input type="radio" name="login" value={v} checked={login === v} onChange={() => setLogin(v)} className="mt-0.5 size-4 accent-brand-700" />
              <span><span className="font-semibold">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">They get an email with an activation link. When they open it and tap <b>Activate my account</b>, the portal creates their username and password and shows it to them. You never see their password.</p>
      )}
      <div className="flex justify-end"><SubmitButton>{role !== "admin" && login === "credentials" ? "Create login" : "Send invitation"}</SubmitButton></div>
    </ActionForm>
  );
}
