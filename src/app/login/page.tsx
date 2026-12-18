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
    <AuthShell title="Welcome back" subtitle="Sign in with your username or the email registered at Briwon Academy.">
      <SupabaseSetupNote />
      {sp.error === "device" && (
        <div className="mb-6"><InfoNote tone="amber">You were signed out on this device because your account is in use on another device. Your account works on one phone or computer at a time. Sign in again to send a request to the academy office, or ask an admin to move your account to this device.</InfoNote></div>
      )}
      {sp.error === "idle" && (
        <div className="mb-6"><InfoNote tone="amber">You were signed out because the portal was not used for a while. This keeps the admin panel safe on shared computers. Sign in again to continue.</InfoNote></div>
      )}
      {linkError && (
        <div className="mb-6 space-y-3">
          <InfoNote tone="amber">{linkError}</InfoNote>
          {sp.error !== "config" && (
            <Link href="/forgot-password" className="block rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-center text-sm font-semibold text-brand-700 hover:bg-brand-100">
              Send me a new reset link
            </Link>
          )}
        </div>
      )}
      <LoginForm next={sp.next} />
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">Forgot your password?</Link>
      </p>
      <p className="mt-8 text-center text-sm text-muted">New here? <Link href="/join" className="font-semibold text-brand-600 hover:underline">Request your login</Link></p>
      <p className="mt-2 text-center text-xs text-muted">The academy approves your request and sends your username and password on WhatsApp.</p>
    </AuthShell>
  );
}
