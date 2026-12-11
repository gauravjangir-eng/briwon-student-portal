"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

/** The Supabase browser library is loaded only when someone sets up two-step sign-in. */
async function supabaseClient() {
  return (await import("@/lib/supabase/client")).createClient();
}

type Setup = { factorId: string; qr: string; secret: string };

/** Turn two-step sign-in (an authenticator app such as Google Authenticator or Microsoft Authenticator) on or off. */
export function TwoStepCard({ enabled, recommended }: { enabled: boolean; recommended: boolean }) {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Leaving half-way leaves an unverified factor behind; clear old ones before starting again.
  async function clearUnverified() {
    const supabase = await supabaseClient();
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  async function start() {
    setBusy(true); setError("");
    await clearUnverified();
    const { data, error } = await (await supabaseClient()).auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (error || !data) { setError(/disabled|not enabled/i.test(error?.message ?? "") ? "Two-step sign-in is not switched on for this portal yet." : "Could not start set-up. Please try again."); return; }
    setSetup({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!setup) return;
    setBusy(true); setError("");
    const { error } = await (await supabaseClient()).auth.mfa.challengeAndVerify({ factorId: setup.factorId, code: code.trim() });
    setBusy(false);
    if (error) { setError("That code did not work. Try the newest code from the app."); return; }
    toast.success("Two-step sign-in is on. You will be asked for a code each time you sign in.");
    setSetup(null); setCode("");
    router.refresh();
  }

  async function turnOff() {
    if (!window.confirm("Turn off two-step sign-in? Your account will be protected by your password only.")) return;
    setBusy(true); setError("");
    const supabase = await supabaseClient();
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? []) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (error) { setBusy(false); setError("Could not turn it off. Sign out, sign in again with your code, then try again."); return; }
    }
    await supabase.auth.refreshSession();
    setBusy(false);
    toast.success("Two-step sign-in is off.");
    router.refresh();
  }

  useEffect(() => { if (!setup) setCode(""); }, [setup]);

  if (enabled) return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-emerald-700"><ShieldCheck className="size-4" /> On. You enter a code from your authenticator app each time you sign in.</p>
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      <Button variant="outline" size="sm" onClick={turnOff} disabled={busy}>Turn off</Button>
    </div>
  );

  if (!setup) return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Off. {recommended ? "Strongly recommended for admin accounts: " : ""}after your password you also enter a 6-digit code from an app on your phone, so a stolen password alone cannot open your account.</p>
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      <Button size="sm" onClick={start} disabled={busy}>{busy ? "Starting…" : "Set up two-step sign-in"}</Button>
    </div>
  );

  return (
    <form onSubmit={confirm} className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password …).</li>
        <li>Scan this code with the app, or type the key below.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={setup.qr} alt="QR code for your authenticator app" className="size-44 rounded-lg border border-line bg-white p-2" />
      <p className="break-all font-mono text-xs">{setup.secret}</p>
      <Field label="6-digit code" name="mfa_code" error={error ? [error] : undefined}>
        <Input id="mfa_code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Turn on"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => { void clearUnverified(); setSetup(null); }}>Cancel</Button>
      </div>
    </form>
  );
}
