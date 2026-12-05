"use client";
import * as React from "react";
import { useActionState, useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Link2, Mail, PencilLine, Smartphone, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { createSetupLink, decideDeviceRequest, generateLogin, setLoginManually, resendInvitation, resetDevice, sendPasswordReset, setAdminAccess, setUserActive } from "@/lib/actions/users";
import type { AccountStatus } from "@/lib/accounts";
import { AccessPanel, InviteButton, accessFrom, type AccessShareData } from "@/components/access-panel";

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

/** "Create username & password now": the result is kept by the dialog, because the row turns Active right after. */
function GenerateLoginButton({ row, onDone }: { row: UserRow; onDone: (a: AccessShareData) => void }) {
  const [state, run] = useActionState(generateLogin, null);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    const access = accessFrom(state);
    if (state.ok && access) { onDone(access); router.refresh(); } else if (state.message) toast.error(state.message);
  }, [state, router, onDone]);
  return (
    <form action={run}>
      <input type="hidden" name="kind" value={row.kind} />
      <input type="hidden" name="id" value={row.id} />
      <SubmitButton size="sm" pendingText="Creating…" className="w-full justify-start"><UserCheck /> Create username &amp; password now (works at once)</SubmitButton>
    </form>
  );
}

/** "Set username & password yourself": the admin chooses both; shown again in the AccessPanel to send on WhatsApp. */
function ManualLoginForm({ row, onDone }: { row: UserRow; onDone: (a: AccessShareData) => void }) {
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(true);
  const router = useRouter();
  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="w-full justify-start" onClick={() => setOpen(true)}>
        <PencilLine /> Set username &amp; password yourself
      </Button>
    );
  }
  return (
    <div className="rounded-xl border border-line p-3">
      <ActionForm action={setLoginManually} onSuccessClose={false} onSuccess={(s) => { const a = accessFrom(s); if (a) { onDone(a); router.refresh(); } }}>
        <input type="hidden" name="kind" value={row.kind} />
        <input type="hidden" name="id" value={row.id} />
        <FormField label="Username" name="username" required hint="Small letters, numbers, dot or underscore. Must be unique.">
          <Input id={`username-${row.id}`} name="username" defaultValue={row.username ?? ""} autoComplete="off" autoCapitalize="none" spellCheck={false} className="font-mono" />
        </FormField>
        <FormField label="Password" name="password" required hint="At least 8 characters, with a letter and a number.">
          <div className="flex gap-2">
            <Input id={`password-${row.id}`} name="password" type={show ? "text" : "password"} autoComplete="new-password" className="font-mono" />
            <Button type="button" variant="outline" size="icon" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff /> : <Eye />}</Button>
          </div>
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="must_change" className="size-4 accent-brand-700" />
          Ask them to choose a new password at first sign-in
        </label>
        {row.status === "active" && <p className="text-xs text-amber-800">This person already uses their account: their current password stops working.</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <SubmitButton size="sm" pendingText="Saving…">Save login</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function ShareAccess({ row, loginUrl }: { row: UserRow; loginUrl: string }) {
  const notAccepted = row.status === "not_invited" || row.status === "invited";
  const [made, setMade] = useState<AccessShareData | null>(null);
  return (
    <Dialog wide title={`Login & access: ${row.name}`} description="Create a login they can use right away (auto, or set the username & password yourself), or send an invitation / one-time setup link."
      trigger={<Button size="sm" variant="outline"><KeyRound /> Login & access</Button>}>
      <div className="space-y-4">
        <CopyRow label="Portal login URL" value={loginUrl} />
        {row.username && <CopyRow label="Username (login ID)" value={row.username} mono />}
        <CopyRow label={row.kind === "student" ? "Student ID" : "Mentor ID"} value={row.code ?? "—"} mono />
        <CopyRow label="Login email" value={row.email} />
        {made ? (
          <div className="border-t border-line pt-4"><AccessPanel access={made} /></div>
        ) : row.status === "inactive" ? (
          <p className="border-t border-line pt-4 text-sm text-muted">This account is deactivated. Activate it before sharing access.</p>
        ) : (
          <>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{notAccepted ? "Give login" : "Forgot password"}</p>
              {notAccepted ? (
                <>
                  <GenerateLoginButton row={row} onDone={setMade} />
                  <InviteButton action={resendInvitation} fields={{ kind: row.kind, id: row.id }} className="w-full justify-start"
                    label={<><Mail /> {row.status === "not_invited" ? "Give access (email + WhatsApp)" : "Resend access (email + WhatsApp)"}</>} />
                  <SetupLink row={row} />
                </>
              ) : (
                <RunAction action={sendPasswordReset} row={row} pendingText="Sending…"><Mail /> Email a password reset link</RunAction>
              )}
              <ManualLoginForm row={row} onDone={setMade} />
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

/** Admins tab: remove another admin, or give a removed admin access back. Never shown on your own row. */
export function AdminAccessButton({ profileId, name, active, isMe, lastAdmin }: { profileId: string; name: string; active: boolean; isMe: boolean; lastAdmin: boolean }) {
  if (isMe) return <span className="text-xs text-muted">You</span>;
  if (active && lastAdmin) return <span className="text-xs text-muted">Last admin</span>;
  return (
    <ConfirmAction action={setAdminAccess} fields={{ profile_id: profileId, remove: String(active) }}
      label={active ? "Remove admin" : "Restore access"} variant={active ? "ghost" : "outline"}
      title={active ? `Remove ${name} as admin?` : `Restore admin access for ${name}?`}
      description={active
        ? "They are signed out on their next click and can no longer open the portal. Their past actions stay in the audit log. You can restore access later."
        : "They get full admin access again and can sign in with their existing password."}
      confirmLabel={active ? "Remove admin" : "Restore access"} confirmVariant={active ? "danger" : "primary"} />
  );
}
