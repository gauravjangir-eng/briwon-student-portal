"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export function MfaForm({ next }: { next: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = data?.totp?.[0];
    if (!factor) { setBusy(false); setError("No authenticator is set up for this account."); return; }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) { setBusy(false); setError("That code did not work. Check the time on your phone and try the newest code."); return; }
    router.replace(next);
    router.refresh();
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <form onSubmit={verify} className="space-y-4">
      <Field label="6-digit code" name="code" error={error ? [error] : undefined}>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </Field>
      <Button type="submit" className="w-full" size="lg" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Continue"}</Button>
      <button type="button" onClick={signOut} className="w-full text-center text-sm text-muted hover:underline">Sign out</button>
      <p className="text-xs text-muted">Lost your phone? Ask another admin to remove two-step sign-in from your account.</p>
    </form>
  );
}
