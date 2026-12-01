"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createEmailLinkClient } from "@/lib/supabase/email-links";
import { env, isSupabaseConfigured } from "@/lib/env";
import { homeFor, getCurrentUser, type Role } from "@/lib/auth";
import { fail, ok, parseForm, type ActionResult } from "./result";
import { passwordSchema } from "@/lib/validation";
import { safeNextPath } from "@/lib/redirects";

const NOT_CONFIGURED = "The portal is not connected to Supabase yet. Please contact the academy office.";

const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function signIn(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  const parsed = parseForm(signInSchema, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email.toLowerCase(), password: parsed.data.password });
  if (error || !data.user) {
    return fail(error?.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : "Incorrect email or password.");
  }
  // Three different problems used to share one "inactive" message, which hid the real cause.
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).maybeSingle();
  if (profileError || !profile || !profile.is_active) {
    await supabase.auth.signOut();
    if (profileError) {
      console.error("[sign in] profile read failed", profileError.code);
      // The database error code (e.g. 42501 = permission denied) is not secret and tells the academy what to fix.
      return fail(`Your password is correct, but your portal profile could not be loaded (database error ${profileError.code ?? "unknown"}). Please contact the academy office.`);
    }
    if (!profile) {
      console.error("[sign in] no profile row for an existing auth user");
      return fail("Your password is correct, but this sign-in has no portal profile yet. Please contact the academy office.");
    }
    return fail("Your account is inactive. Please contact the academy office.");
  }
  const target = safeNextPath(parsed.data.next, homeFor(profile.role as Role));
  // Accounts with two-step sign-in go to the code page first
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect(`/mfa?next=${encodeURIComponent(target)}`);
  redirect(target);
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function requestPasswordReset(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ email: z.email("Enter a valid email address") }), formData);
  if (parsed.error) return parsed.error;
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  try {
    // Implicit-flow client: the link must work from any device and after more than 5 minutes.
    const { error } = await createEmailLinkClient().auth.resetPasswordForEmail(parsed.data.email.toLowerCase(), {
      redirectTo: `${env.siteUrl}/auth/confirm?next=/set-password`,
    });
    // Rate limits apply to everyone, so saying so does not reveal whether the account exists.
    if (error?.status === 429) return fail("Too many reset requests. Please wait a few minutes and try again.");
    if (error) console.error("[password reset]", error.code ?? error.name, error.status);
  } catch (e) {
    console.error("[password reset]", e instanceof Error ? e.name : "unknown error");
    return fail("Could not send the reset email right now. Please try again in a few minutes.");
  }
  // Same response whether or not the account exists (prevents account discovery)
  return ok("If an account exists for that email, a reset link is on its way.");
}

export async function setPassword(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  // Setting a password needs only a valid sign-in session (from the invitation or reset link),
  // not a complete portal profile: an account without a linked student record must still be able to do it.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Your link has expired or was already used. Please request a new reset link.");
  const parsed = parseForm(passwordSchema, formData);
  if (parsed.error) return parsed.error;
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return fail("Choose a password different from your current one.");
    if (error.code === "weak_password") return fail("That password is too weak. Use at least 8 characters with a letter and a number.");
    if (error.code === "reauthentication_needed" || error.code === "insufficient_aal") return fail("Please sign in again (with your two-step code if you use one), then change your password from Account.");
    console.error("[set password]", error.code ?? error.name, error.status);
    return fail("Could not update your password. Please try again.");
  }
  const portalUser = await getCurrentUser();
  return ok("Password saved.", { redirect: portalUser ? homeFor(portalUser.role) : "/login" });
}
