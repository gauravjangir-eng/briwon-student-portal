"use client";
import * as React from "react";
import { useActionState, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Link2, Mail, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmAction, Dialog, SubmitButton } from "@/components/ui/client";
import { createSetupLink, resendInvitation, sendPasswordReset, setUserActive } from "@/lib/actions/users";
import type { AccountStatus } from "@/lib/accounts";

export type UserRow = {
  kind: "student" | "mentor";
  id: string;
  profileId: string | null;
  name: string;
  email: string;
  code: string | null;
  status: AccountStatus;
};

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className="flex items-center gap-2">
        <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} aria-label={label}
          className={`h-10 min-w-0 flex-1 rounded-lg border border-line bg-slate-50 px-3 text-sm ${mono ? "font-mono" : ""}`} />
        <Button type="button" variant="outline" size="icon" onClick={copy} aria-label={`Copy ${label}`}>{copied ? <Check /> : <Copy />}</Button>
      </div>
    </div>
  );
}

/** Small form that runs an account action and shows the result as a toast. */
function RunAction({ action, row, children, pendingText }: { action: typeof resendInvitation; row: UserRow; children: React.ReactNode; pendingText: string }) {
  const [state, run] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok) { toast.success(state.message); router.refresh(); } else if (state.message) toast.error(state.message);
  }, [state, router]);
  return (
    <form action={run}>
      <input type="hidden" name="kind" value={row.kind} />
      <input type="hidden" name="id" value={row.id} />
      <SubmitButton variant="outline" size="sm" pendingText={pendingText} className="w-full justify-start">{children}</SubmitButton>
    </form>
  );
}

function SetupLink({ row }: { row: UserRow }) {
  const [state, run] = useActionState(createSetupLink, null);
  const link = state?.ok ? String(state.data?.link ?? "") : "";
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok) router.refresh(); // shows the new "Invited" status behind the dialog
    else if (state.message) toast.error(state.message);
  }, [state, router]);
  if (link) {
    return (
      <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
        <CopyRow label="One-time setup link" value={link} />
        <p className="text-xs text-amber-900">Works once and expires. Send it only to {row.name}. Anyone with this link can set the password for this account.</p>
      </div>
    );
  }
  return (
    <form action={run}>
      <input type="hidden" name="kind" value={row.kind} />
      <input type="hidden" name="id" value={row.id} />
      <SubmitButton variant="outline" size="sm" pendingText="Creating…" className="w-full justify-start"><Link2 /> Copy setup link (for WhatsApp / SMS)</SubmitButton>
    </form>
  );
}

export function ShareAccess({ row, loginUrl }: { row: UserRow; loginUrl: string }) {
  const notAccepted = row.status === "not_invited" || row.status === "invited";
  return (
    <Dialog wide title={`Share access: ${row.name}`} description="Passwords are never shown. The person always sets their own password through a secure Supabase link."
      trigger={<Button size="sm" variant="outline"><Share2 /> Share access</Button>}>
      <div className="space-y-4">
        <CopyRow label="Portal login URL" value={loginUrl} />
        <CopyRow label={row.kind === "student" ? "Student ID" : "Mentor ID"} value={row.code ?? "—"} mono />
        <CopyRow label="Login email" value={row.email} />
        <div className="space-y-2 border-t border-line pt-4">
          {row.status === "inactive" ? (
            <p className="text-sm text-muted">This account is deactivated. Activate it before sharing access.</p>
          ) : notAccepted ? (
            <>
              <RunAction action={resendInvitation} row={row} pendingText="Sending…"><Mail /> {row.status === "not_invited" ? "Send invitation email" : "Resend invitation email"}</RunAction>
              <SetupLink row={row} />
            </>
          ) : (
            <RunAction action={sendPasswordReset} row={row} pendingText="Sending…"><KeyRound /> Email a password reset link</RunAction>
          )}
        </div>
      </div>
    </Dialog>
  );
}

export function ToggleActive({ row }: { row: UserRow }) {
  if (!row.profileId || row.status === "not_invited") return null;
  const active = row.status !== "inactive";
  return (
    <ConfirmAction action={setUserActive} fields={{ profile_id: row.profileId, active: String(!active) }}
      label={active ? "Deactivate" : "Activate"} variant={active ? "ghost" : "outline"}
      title={active ? `Deactivate ${row.name}?` : `Activate ${row.name}?`}
      description={active
        ? "They will be signed out of the portal on their next request and cannot sign in. Attendance, marks, fees and other records are kept."
        : "They will be able to sign in again with their existing password."}
      confirmLabel={active ? "Deactivate" : "Activate"} confirmVariant={active ? "danger" : "primary"} />
  );
}
