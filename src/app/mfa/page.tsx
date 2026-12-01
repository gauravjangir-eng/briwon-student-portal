import { redirect } from "next/navigation";
import { AuthShell } from "../auth-shell";
import { MfaForm } from "./mfa-form";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/redirects";

export const metadata = { title: "Enter your sign-in code" };

/** Second step of sign-in for accounts with an authenticator app. */
export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!isSupabaseConfigured) redirect("/login");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const next = safeNextPath(sp.next, "/");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel !== "aal2" || aal.currentLevel === "aal2") redirect(next);
  return (
    <AuthShell title="Enter your sign-in code" subtitle="Open your authenticator app and type the 6-digit code for Briwon Academy.">
      <MfaForm next={next} />
    </AuthShell>
  );
}
