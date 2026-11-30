import { AuthShell } from "../../auth-shell";
import { HashSession } from "./hash-session";

export const metadata = { title: "Signing you in" };

/** Landing page for email links whose session arrives in the URL fragment (see HashSession). */
export default async function AuthCallbackPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Signing you in…" subtitle="Please wait a moment.">
      <HashSession next={next ?? "/set-password"} />
    </AuthShell>
  );
}
