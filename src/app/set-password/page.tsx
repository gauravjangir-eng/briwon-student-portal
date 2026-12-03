import { redirect } from "next/navigation";
import { AuthShell } from "../auth-shell";
import { SetPasswordForm } from "./set-password-form";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Set your password" };

/**
 * Reached from an invitation or password-reset link once /auth/confirm or /auth/callback has
 * created the sign-in session. Only that session is needed here, not a complete portal profile,
 * so an account that is not linked to a student record yet can still set its password.
 */
export default async function SetPasswordPage() {
  if (!isSupabaseConfigured) redirect("/login?error=config");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=session");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];
  // First visit from an invitation: offer one-tap activation (username + generated password).
  const firstTime = !user.user_metadata?.activated_at && Boolean(user.invited_at);
  return (
    <AuthShell
      title={firstTime ? (firstName ? `Hi ${firstName}, activate your account` : "Activate your account") : (firstName ? `Hi ${firstName}, set your password` : "Set your password")}
      subtitle={firstTime ? `For ${user.email}. Tap Activate and we create your username and password.` : `For ${user.email}. Choose a password only you know, or let us make one. The academy can never see it.`}>
      <SetPasswordForm activate={firstTime} />
    </AuthShell>
  );
}
