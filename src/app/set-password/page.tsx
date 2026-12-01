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
  return (
    <AuthShell title={firstName ? `Hi ${firstName}, set your password` : "Set your password"} subtitle={`For ${user.email}. Choose a password only you know. The academy can never see it.`}>
      <SetPasswordForm />
    </AuthShell>
  );
}
