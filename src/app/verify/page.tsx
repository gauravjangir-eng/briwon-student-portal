import { redirect } from "next/navigation";
import { createClient as createPublic } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/env";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Verify a certificate" };

async function go(formData: FormData) {
  "use server";
  const raw = String(formData.get("code") ?? "").trim().slice(0, 300);
  const match = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (match) redirect(`/verify/${match[0].toLowerCase()}`);
  // A printed certificate number, e.g. BRI-CERT-2026-0001
  if (isSupabaseConfigured && /^[a-z]{2,10}-cert-\d{4}-\d{3,6}$/i.test(raw)) {
    const supabase = createPublic(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
    const { data: token } = await supabase.rpc("certificate_token_by_number", { p_number: raw });
    if (token) redirect(`/verify/${token}`);
    redirect("/verify?notfound=1");
  }
  redirect("/verify?invalid=1");
}

export default async function VerifyIndex({ searchParams }: { searchParams: Promise<{ invalid?: string; notfound?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-card">
        <Link href="/"><BrandLogo /></Link>
        <h1 className="mt-6 text-2xl font-bold">Verify a certificate</h1>
        <p className="mt-1 text-sm text-muted">Scan the QR code on the certificate, or enter the certificate number (for example BRI-CERT-2026-0001) or the verification link printed on it.</p>
        <form action={go} className="mt-6 space-y-3">
          <Input name="code" placeholder="Certificate number or verification link" aria-label="Certificate number or verification link" required />
          {sp.invalid && <p className="text-sm text-red-600">That does not look like a certificate number or verification link.</p>}
          {sp.notfound && <p className="text-sm text-red-600">No issued certificate has that number. Check it and try again, or contact Briwon Academy.</p>}
          <Button type="submit" className="w-full">Verify</Button>
        </form>
      </div>
    </div>
  );
}
