"use client";
import * as React from "react";
import { useActionState, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Link2, Mail, MessageCircle, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmAction, Dialog, SubmitButton } from "@/components/ui/client";
import { createSetupLink, decideDeviceRequest, generateLogin, resendInvitation, resetDevice, sendPasswordReset, setUserActive } from "@/lib/actions/users";
import type { AccountStatus } from "@/lib/accounts";
import { InviteButton } from "@/components/access-panel";

export type UserRow = {
  kind: "student" | "mentor";
  id: string;
  profileId: string | null;
  name: string;
  email: string;
  code: string | null;
  status: AccountStatus;
  /** Login username (auto-generated) */
  username?: string | null;
  /** The one device this account is bound to */
  device?: { label: string; boundAt: string } | null;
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

/** Username + password shown once after they are generated, with a ready-made WhatsApp / SMS message. */
export function CredentialsPanel({ data: d, message: note }: { data: Record<string, string>; message?: string }) {
  const message = `Hello ${d.name}, your Briwon Academy portal login:\nLink: ${d.loginUrl}\nUsername: ${d.username}\nPassword: ${d.password}\nPlease change your password after signing in. Your account works on one phone or computer only.`;
  return (
    <div className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-3">
      <p className="text-sm font-semibold text-green-900">{note ? `${note} ` : ""}Copy these now: the password is not shown again.</p>
      <CopyRow label="Username (login ID)" value={d.username} mono />
      <CopyRow label="Password" value={d.password} mono />
      <CopyRow label="Message for WhatsApp / SMS" value={message.replace(/\n/g, " | ")} />
      <Button asChild variant="outline" size="sm" className="w-full justify-start">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Share on WhatsApp</a>
      </Button>
      <p className="text-xs text-green-900">They will be asked to choose their own password the first time they sign in.</p>
    </div>
  );
}

/**
 * Creates the login (or a new password) and shows the username + password once, with a ready-made
 * message for WhatsApp / SMS. The person must choose their own password after the first sign-in.
 */
function GenerateLogin({ row }: { row: UserRow }) {
  const [state, run] = useActionState(generateLogin, null);
  const router = useRouter();
  const d = state?.ok ? (state.data as Record<string, string>) : null;
  useEffect(() => {
    if (!state) return;
    if (state.ok) router.refresh();
    else if (state.message) toast.error(state.message);
  }, [state, router]);
  if (d) return <CredentialsPanel data={d} message={state?.message} />;
  const hasAccount = row.status === "active" || row.status === "invited";
  return (
    <form action={run}>
      <input type="hidden" name="kind" value={row.kind} />
      <input type="hidden" name="id" value={row.id} />
      <SubmitButton size="sm" pendingText="Generating…" className="w-full justify-start">
        <KeyRound /> {hasAccount ? "Generate a new password" : "Generate login ID & password"}
      </SubmitButton>
    </form>
  );
}

/** Small form that runs an action with hidden fields and reports the result as a toast. */
function QuickAction({ action, fields, children, variant = "outline", pendingText }: {
  action: typeof resetDevice; fields: Record<string, string>; children: React.ReactNode; variant?: "outline" | "primary" | "ghost" | "danger"; pendingText: string;
}) {
  const [state, run] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok) { toast.success(state.message); router.refresh(); } else if (state.message) toast.error(state.message);
  }, [state, router]);
  return (
    <form action={run}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant={variant} size="sm" pendingText={pendingText}>{children}</SubmitButton>
    </form>
  );
}

export function DeviceRequestButtons({ requestId }: { requestId: string }) {
  return (
    <div className="flex justify-end gap-2">
      <QuickAction action={decideDeviceRequest} fields={{ request_id: requestId, approve: "true" }} variant="primary" pendingText="Approving…">Approve</QuickAction>
      <QuickAction action={decideDeviceRequest} fields={{ request_id: requestId, approve: "false" }} variant="ghost" pendingText="Rejecting…">Reject</QuickAction>
    </div>
  );
}

export function ResetDeviceButton({ profileId }: { profileId: string }) {
  return <QuickAction action={resetDevice} fields={{ profile_id: profileId }} pendingText="Resetting…"><Smartphone /> Reset device</QuickAction>;
}

export function ShareAccess({ row, loginUrl }: { row: UserRow; loginUrl: string }) {
  const notAccepted = row.status === "not_invited" || row.status === "invited";
  return (
    <Dialog wide title={`Login & access: ${row.name}`} description="Generate a login ID and password to hand over, or let them set their own password through an email link."
      trigger={<Button size="sm" variant="outline"><KeyRound /> Login & access</Button>}>
      <div className="space-y-4">
        <CopyRow label="Portal login URL" value={loginUrl} />
        {row.username && <CopyRow label="Username (login ID)" value={row.username} mono />}
        <CopyRow label={row.kind === "student" ? "Student ID" : "Mentor ID"} value={row.code ?? "—"} mono />
        <CopyRow label="Login email" value={row.email} />
        {row.status === "inactive" ? (
          <p className="border-t border-line pt-4 text-sm text-muted">This account is deactivated. Activate it before sharing access.</p>
        ) : (
          <>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Login ID & password</p>
              <GenerateLogin row={row} />
            </div>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Or by email</p>
              {notAccepted ? (
                <>
                  <InviteButton action={resendInvitation} fields={{ kind: row.kind, id: row.id }} className="w-full justify-start"
                    label={<><Mail /> {row.status === "not_invited" ? "Give access (email + WhatsApp)" : "Resend access (email + WhatsApp)"}</>} />
                  <SetupLink row={row} />
                </>
              ) : (
                <RunAction action={sendPasswordReset} row={row} pendingText="Sending…"><Mail /> Email a password reset link</RunAction>
              )}
            </div>
            {row.profileId && (
              <div className="space-y-2 border-t border-line pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Device</p>
                {row.device ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm"><Smartphone className="mr-1 inline size-4 text-muted" />{row.device.label}<span className="block text-xs text-muted">Signed in on this device only</span></p>
                    <ResetDeviceButton profileId={row.profileId} />
                  </div>
                ) : <p className="text-sm text-muted">Not bound yet. The first phone or computer they sign in on becomes their device.</p>}
              </div>
            )}
          </>
        )}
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
