import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "../auth-shell";
import { LoginForm } from "./login-form";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { InfoNote } from "@/components/ui/misc";
import { LINK_ERRORS, type LinkError } from "@/lib/redirects";
import { SupabaseSetupNote } from "../supabase-setup-note";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  const linkError = sp.error && Object.hasOwn(LINK_ERRORS, sp.error) ? LINK_ERRORS[sp.error as LinkError] : null;
  return (
    <AuthShell title="Welcome back" subtitle="Sign in with the email registered at Briwon Academy.">
      <SupabaseSetupNote />
      {linkError && <div className="mb-6"><InfoNote tone="amber">{linkError}</InfoNote></div>}
      <LoginForm next={sp.next} />
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">Forgot your password?</Link>
      </p>
      <p className="mt-8 text-center text-xs text-muted">Accounts are created by the academy. New students receive an email invitation to set their password.</p>
    </AuthShell>
  );
}
