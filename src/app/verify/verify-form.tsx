"use client";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { verifyCertificate, type VerifyState } from "@/lib/actions/verify";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CertificateResult } from "./certificate-result";

export function VerifyForm() {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyCertificate, { status: "idle" });
  if (state.status === "found") {
    return (
      <div className="mt-6">
        <CertificateResult cert={state.cert} />
        <p className="mt-8 text-center text-sm"><button type="button" onClick={() => window.location.assign("/verify")} className="text-brand-600 hover:underline">Verify another certificate</button></p>
      </div>
    );
  }
  return (
    <form action={action} className="mt-6 space-y-3">
      <label className="block text-sm font-medium" htmlFor="number">Certificate number</label>
      <Input id="number" name="number" placeholder="BRI-CERT-2026-0001" autoComplete="off" required />
      <label className="block text-sm font-medium" htmlFor="name">Certificate holder&apos;s full name</label>
      <Input id="name" name="name" placeholder="As printed on the certificate" autoComplete="off" required />
      {state.status === "error" && <p className="text-sm text-red-600" role="alert">{state.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Verify</Button>
    </form>
  );
}
