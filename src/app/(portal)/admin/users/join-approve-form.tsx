"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { accessFrom, type AccessShareData } from "@/components/access-panel";
import { Input, Select } from "@/components/ui/input";
import { approveJoinRequest } from "@/lib/actions/join";
import { cn } from "@/lib/utils";

type BatchOpt = { id: string; code: string; name: string; status: string; course_id?: string; courses: { name: string } | null };
type Role = "student" | "mentor" | "admin";

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "student", label: "Student", hint: "Gets a Student ID, joins the batch you choose and can punch in for its classes." },
  { value: "mentor", label: "Mentor", hint: "Gets a Mentor ID. Assign batches from Batches." },
  { value: "admin", label: "Admin", hint: "Full access to the whole portal, including fees and logins. Only for trusted staff." },
];

// No 0/O, 1/l/I: easy to read out or type from a phone screen.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
const ALL = LETTERS + "23456789";
function newPassword(): string {
  const buf = new Uint32Array(12);
  for (;;) {
    crypto.getRandomValues(buf);
    const s = Array.from(buf, (n) => ALL[n % ALL.length]).join("");
    if (/[A-Za-z]/.test(s) && /\d/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
  }
}

/** Approve a join request: pick the access, the batch (students) and the password, then send the login. */
export function JoinApproveForm({ id, requestedRole, batches, courseId, onDone }: { id: string; requestedRole: Role; batches: BatchOpt[]; courseId: string | null; onDone: (access: AccessShareData) => void }) {
  const open = batches.filter((b) => b.status === "active" || b.status === "planned");
  const [role, setRole] = useState<Role>(requestedRole);
  const [password, setPassword] = useState(newPassword);
  const suggested = open.find((b) => courseId && b.course_id === courseId)?.id ?? "";
  return (
    <ActionForm action={approveJoinRequest} onSuccess={(s) => { const a = accessFrom(s); if (a) onDone(a); }}>
      <input type="hidden" name="id" value={id} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Give access as</legend>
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
      {role === "student" && (
        <FormField label="Batch" name="batch_id" required>
          <Select id="batch_id" name="batch_id" defaultValue={suggested}>
            <option value="" disabled>Choose a batch</option>
            {open.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.courses?.name ?? b.name}</option>)}
          </Select>
        </FormField>
      )}
      {role === "student" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Fee amount (₹)" name="fee_amount" required hint="The fee agreed with this student. Enter 0 only for a free seat.">
            <Input id="fee_amount" name="fee_amount" type="number" min={0} step="1" inputMode="numeric" />
          </FormField>
          <FormField label="Fee due date" name="fee_due">
            <Input id="fee_due" name="fee_due" type="date" />
          </FormField>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Username" name="username" hint="Leave empty for an automatic one like rahul.sharma.">
          <Input id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="automatic" />
        </FormField>
        <FormField label="Password" name="password" required hint="Generated for you. You can type your own (8+ with a letter and a number).">
          <div className="flex gap-2">
            <Input id="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono" />
            <Button type="button" variant="outline" size="icon" onClick={() => setPassword(newPassword())} aria-label="Generate a new password"><RefreshCw /></Button>
          </div>
        </FormField>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="must_change" defaultChecked className="mt-0.5 size-4 accent-brand-700" /><span>Ask them to choose their own password at first sign-in</span></label>
      {role === "admin" && (
        <FormField label="" name="confirm_admin">
          <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><input type="checkbox" name="confirm_admin" className="mt-0.5 size-4 accent-amber-600" /><span>I confirm this person should get <b>full admin access</b>.</span></label>
        </FormField>
      )}
      <div className="flex justify-end"><SubmitButton pendingText="Approving…">Approve & create login</SubmitButton></div>
    </ActionForm>
  );
}
