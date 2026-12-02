import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { firstName, normalizeReferralCode } from "@/lib/referrals";
import { ReferralForm } from "./referral-form";

export const metadata = { title: "Join Briwon Academy", robots: { index: false, follow: false } };

async function loadLink(raw: string) {
  const code = normalizeReferralCode(raw);
  if (!code || !hasServiceRoleKey()) return null;
  const supabase = createAdminClient();
  const [{ data: owner }, { data: courses }] = await Promise.all([
    supabase.from("referral_codes").select("students(full_name, status, archived_at)").eq("code", code).maybeSingle(),
    supabase.from("courses").select("id, name").eq("status", "active").order("name"),
  ]);
  const s = owner?.students;
  if (!s || s.archived_at || s.status !== "active") return null;
  return { code, referrer: firstName(s.full_name), courses: courses ?? [] };
}

export default async function ReferPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const link = await loadLink(code);
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-6 shadow-card sm:p-8">
        <Link href="/"><BrandLogo /></Link>
        {link ? (
          <>
            <h1 className="mt-6 text-2xl font-bold">Join Briwon Academy</h1>
            <p className="mt-1 text-sm text-muted">
              {link.referrer ? <><span className="font-semibold text-ink">{link.referrer}</span> invited you. </> : null}
              Leave your details and our team will call you about courses, batches and admission.
            </p>
            <ReferralForm code={link.code} courses={link.courses} />
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold">Link not active</h1>
            <p className="mt-2 text-sm text-muted">This referral link is not valid or no longer active. Ask your friend to send it again, or contact Briwon Academy directly.</p>
          </>
        )}
      </div>
    </div>
  );
}
