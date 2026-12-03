"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, KeyRound, Sparkles } from "lucide-react";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import { activateAccount, setPassword } from "@/lib/actions/auth";

type Login = { username: string | null; email: string; password: string; redirect: string };

/**
 * Invitation / reset page. "Activate my account" makes a username + password for the person and shows
 * them once; "Choose my own password" keeps the old way.
 */
export function SetPasswordForm({ activate = false }: { activate?: boolean }) {
  const [state, action] = useActionState(setPassword, null);
  const [act, actAction] = useActionState(activateAccount, null);
  const [own, setOwn] = useState(!activate);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) { toast.success("Password saved. Welcome!"); router.push(String(state.data?.redirect ?? "/")); }
    else if (state?.message) toast.error(state.message);
  }, [state, router]);
  useEffect(() => { if (act && !act.ok && act.message) toast.error(act.message); }, [act]);

  if (act?.ok) return <LoginCard login={act.data as unknown as Login} />;

  return (
    <div className="space-y-5">
      {activate && (
        <form action={actAction} className="space-y-2">
          <SubmitButton className="w-full" size="lg"><Sparkles /> Activate my account</SubmitButton>
          <p className="text-center text-xs text-muted">We create your username and a strong password and show them to you once. Only you see them.</p>
        </form>
      )}
      {activate && !own && (
        <button type="button" onClick={() => setOwn(true)} className="w-full text-center text-sm font-medium text-brand-700 hover:underline">Or choose my own password</button>
      )}
      {own && (
        <form action={action} className="space-y-4">
          {activate && <p className="border-t border-line pt-4 text-sm font-semibold text-ink">Choose my own password</p>}
          <Field label="New password" name="password" error={state?.errors?.password} hint="At least 8 characters with a letter and a number.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Confirm password" name="confirm" error={state?.errors?.confirm}>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full" size="lg" variant={activate ? "outline" : "primary"}>Save password</SubmitButton>
        </form>
      )}
    </div>
  );
}

function LoginCard({ login }: { login: Login }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const text = `Briwon Academy portal\nUsername: ${login.username ?? login.email}\nPassword: ${login.password}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success("Copied"); } catch { toast.error("Could not copy. Please write it down."); }
  };
  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 p-4">
        <p className="flex items-center gap-2 font-semibold text-emerald-800"><Check className="size-5" /> Your account is active</p>
        <dl className="mt-3 space-y-2 text-sm">
          <div><dt className="text-muted">Username</dt><dd className="font-mono text-base font-semibold text-ink">{login.username ?? login.email}</dd></div>
          <div><dt className="text-muted">Email (also works for sign-in)</dt><dd className="font-mono text-ink">{login.email}</dd></div>
          <div><dt className="text-muted">Password</dt><dd className="select-all font-mono text-lg font-bold tracking-wide text-ink">{login.password}</dd></div>
        </dl>
      </div>
      <p className="flex items-start gap-2 text-sm text-muted"><KeyRound className="mt-0.5 size-4 shrink-0" /> Save this now (screenshot or copy). It is shown only once and the academy cannot see it. You can change it later from Account.</p>
      <Button type="button" variant="outline" className="w-full" onClick={copy}><Copy /> Copy username and password</Button>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-700" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved my password</label>
      <Button type="button" size="lg" className="w-full" disabled={!saved} onClick={() => router.push(login.redirect || "/")}>Open the portal</Button>
    </div>
  );
}
