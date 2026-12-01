import Link from "next/link";
import { createClient as createPublic } from "@supabase/supabase-js";
import { ShieldX } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand";
import { env, isSupabaseConfigured } from "@/lib/env";
import { CertificateResult, type PublicCertificate } from "../certificate-result";

export const metadata = { title: "Certificate verification" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let cert: PublicCertificate | null = null;
  if (isSupabaseConfigured && UUID.test(token)) {
    // Anonymous client: can only call verify_certificate(), which returns approved, non-sensitive fields.
    const supabase = createPublic(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
    const { data } = await supabase.rpc("verify_certificate", { p_token: token });
    cert = ((data as PublicCertificate[] | null) ?? [])[0] ?? null;
  }
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="brand-gradient px-8 py-6"><BrandLogo light /></div>
        <div className="p-8">
          {cert ? <CertificateResult cert={cert} /> : (
            <div className="text-center">
              <ShieldX className="mx-auto size-10 text-red-500" />
              <h1 className="mt-3 text-xl font-bold">Certificate not found</h1>
              <p className="mt-1 text-sm text-muted">We could not find an issued certificate for this code. Check the link, or contact Briwon Academy.</p>
            </div>
          )}
          <p className="mt-8 text-center text-sm"><Link href="/verify" className="text-brand-600 hover:underline">Verify another certificate</Link></p>
        </div>
      </div>
    </div>
  );
}
