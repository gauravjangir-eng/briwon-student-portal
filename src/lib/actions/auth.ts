"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { PUNCH_PROMPT_COOKIE } from "@/lib/punch";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { MFA_SETUP_URL, homeFor, getCurrentUser, type Role } from "@/lib/auth";
import { fail, ok, parseForm, type ActionResult } from "./result";
import { passwordSchema } from "@/lib/validation";
import { safeNextPath } from "@/lib/redirects";
import { classifyLogin } from "@/lib/login-id";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { currentDevice } from "@/lib/device-server";
import { generatePassword } from "@/lib/generated-password";
import { sendResetEmail } from "@/lib/invites";
import { logSecurityEvent } from "@/lib/security-log";
import { loginLocked } from "@/lib/login-lock";
import { LOCKED_MESSAGE } from "@/lib/login-lock-rule";

const NOT_CONFIGURED = "The portal is not connected to Supabase yet. Please contact the academy office.";

const signInSchema = z.object({
  login: z.string().min(1, "Enter your email or username"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

const BAD_LOGIN = "Incorrect username/email or password.";

/**
 * The email behind a username or Student / Mentor ID. Looked up on the server with the service role,
 * so nobody can use the login page (or the public API) to find out someone's email address.
 */
async function emailForLogin(login: string): Promise<{ email: string } | { error: string }> {
  const id = classifyLogin(login);
  if (!id) return { error: "Enter your email address or username." };
  if (id.kind === "email") return { email: id.value };
  if (!hasServiceRoleKey()) return { error: "Username sign-in is not set up yet. Please sign in with your email address." };
  const admin = createAdminClient();
  if (id.kind === "username") {
    const { data } = await admin.from("profiles").select("email").eq("username", id.value).maybeSingle();
    return data ? { email: data.email } : { error: BAD_LOGIN };
  }
  const [{ data: s }, { data: t }] = await Promise.all([
    admin.from("students").select("email").eq("student_code", id.value).maybeSingle(),
    admin.from("trainers").select("email").eq("trainer_code", id.value).maybeSingle(),
  ]);
  const email = s?.email ?? t?.email;
  return email ? { email } : { error: BAD_LOGIN };
}

export async function signIn(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  const parsed = parseForm(signInSchema, formData);
  if (parsed.error) return parsed.error;
  const who = await emailForLogin(parsed.data.login);
  // Same message as a wrong password, so the form never reveals which usernames exist.
  if ("error" in who) {
    if (who.error === BAD_LOGIN) await logSecurityEvent("login_failed", { login: parsed.data.login, details: { reason: "unknown login" } });
    return fail(who.error);
  }
  // Too many wrong passwords for this account: pause it (stops password guessing). Not even tried,
  // so a correct guess during the pause is not revealed either.
  if (await loginLocked(who.email)) return fail(LOCKED_MESSAGE);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: who.email, password: parsed.data.password });
  if (error || !data.user) {
    if (error?.status !== 429) await logSecurityEvent("login_failed", { email: who.email, details: { reason: "wrong password" } });
    return fail(error?.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : BAD_LOGIN);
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
    await logSecurityEvent("login_inactive", { profileId: data.user.id });
    return fail("Your account is inactive. Please contact the academy office.");
  }
  // One device per account (students and mentors). A sign-in from another device is held for an admin.
  if (profile.role !== "admin") {
    const device = await currentDevice({ create: true });
    const { data: check, error: deviceError } = await supabase.rpc("claim_device", { p_device: device.hash ?? "", p_label: device.label, p_request: true });
    if (deviceError && deviceError.code !== "PGRST202") console.error("[sign in] device check failed", deviceError.code);
    if (check === "blocked") {
      // "local": end only this attempt. A global sign-out would also log out the approved device.
      await supabase.auth.signOut({ scope: "local" });
      await logSecurityEvent("device_blocked", { profileId: data.user.id });
      return fail("This account is already signed in on another device. We have sent a request to the academy office: you can sign in here as soon as an admin approves this device.");
    }
  }
  // Students see the attendance punch popup first after signing in (admins and mentors never do).
  // It only asks: attendance is saved when the student presses PUNCH IN, never by signing in.
  const jar = await cookies();
  if (profile.role === "student") jar.set(PUNCH_PROMPT_COOKIE, "1", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 3600 });
  else jar.delete(PUNCH_PROMPT_COOKIE);
  // Admins: the browser's (hashed) id goes with the event, so a sign-in from a new device alerts every admin.
  const adminDevice = profile.role === "admin" ? (await currentDevice({ create: true })).hash?.slice(0, 32) : undefined;
  await logSecurityEvent("login_success", { profileId: data.user.id, details: { role: profile.role, ...(adminDevice ? { device: adminDevice } : {}) } });
  const target = safeNextPath(parsed.data.next, homeFor(profile.role as Role));
  // Accounts with two-step sign-in go to the code page first
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect(`/mfa?next=${encodeURIComponent(target)}`);
  // Admin without two-step while the academy requires it: straight to the setup page (one redirect, not two).
  if (profile.role === "admin" && aal?.nextLevel !== "aal2") {
    const { data: rules } = await supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle();
    if ((rules as { require_admin_mfa?: boolean } | null)?.require_admin_mfa === true) redirect(MFA_SETUP_URL);
  }
  redirect(target);
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    await supabase.auth.signOut();
    if (data.user) await logSecurityEvent("logout", { profileId: data.user.id });
  }
  (await cookies()).delete(PUNCH_PROMPT_COOKIE);
  redirect("/login");
}

/** Admin left the portal open without using it: sign out this browser only and say why on the login page. */
export async function idleSignOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    await supabase.auth.signOut({ scope: "local" });
    if (data.user) await logSecurityEvent("idle_logout", { profileId: data.user.id });
  }
  (await cookies()).delete(PUNCH_PROMPT_COOKIE);
  redirect("/login?error=idle");
}

export async function requestPasswordReset(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ email: z.email("Enter a valid email address") }), formData);
  if (parsed.error) return parsed.error;
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  try {
    // Implicit-flow client: the link must work from any device and after more than 5 minutes.
    const { error } = await sendResetEmail(parsed.data.email.toLowerCase());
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
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password, data: { activated_at: user.user_metadata?.activated_at ?? new Date().toISOString() } });
  if (error) {
    if (error.code === "same_password") return fail("Choose a password different from your current one.");
    if (error.code === "weak_password") return fail("That password is too weak. Use at least 8 characters with a letter and a number.");
    if (error.code === "reauthentication_needed" || error.code === "insufficient_aal") return fail("Please sign in again (with your two-step code if you use one), then change your password from Account.");
    console.error("[set password]", error.code ?? error.name, error.status);
    return fail("Could not update your password. Please try again.");
  }
  // An admin-generated password has now been replaced by the person's own.
  await supabase.from("profiles").update({ must_change_password: false }).eq("id", user.id).eq("must_change_password", true);
  await logSecurityEvent("password_changed", { profileId: user.id });
  const portalUser = await getCurrentUser();
  return ok("Password saved.", { redirect: portalUser ? homeFor(portalUser.role) : "/login" });
}

/**
 * "Activate my account" on the invitation page: the portal picks a strong password for the person and
 * shows it to them once, together with their username. Needs only the sign-in session from the
 * invitation link. The password is never stored, logged or shown to anyone else; they can change it
 * any time from Account.
 */
export async function activateAccount(): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Your link has expired or was already used. Ask the academy to send a new invitation.");
  const password = generatePassword();
  const { error } = await supabase.auth.updateUser({ password, data: { activated_at: user.user_metadata?.activated_at ?? new Date().toISOString() } });
  if (error) {
    if (error.code === "reauthentication_needed" || error.code === "insufficient_aal") return fail("Please sign in again, then change your password from Account.");
    console.error("[activate]", error.code ?? error.name, error.status);
    return fail("Could not activate your account. Please try again.");
  }
  await supabase.from("profiles").update({ must_change_password: false }).eq("id", user.id).eq("must_change_password", true);
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  const portalUser = await getCurrentUser();
  return ok("Account activated.", { username: profile?.username ?? null, email: user.email ?? "", password, redirect: portalUser ? homeFor(portalUser.role) : "/login" });
}

/** "Forgot your current password?" on Account: emails a reset link to the signed-in person's own address. */
export async function sendMyResetLink(): Promise<ActionResult> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED);
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in again.");
  const { error } = await sendResetEmail(user.email);
  if (error?.status === 429) return fail("Too many reset requests. Please wait a few minutes and try again.");
  if (error) {
    console.error("[my reset]", error.code ?? error.name, error.status);
    return fail("Could not send the email right now. Ask the academy office to send you a reset link.");
  }
  return ok(`Reset link sent to ${user.email}. Open it to choose a new password.`);
}

/** Ends every session of the signed-in person (all devices), then returns to the login page. */
export async function signOutEverywhere() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    await supabase.auth.signOut({ scope: "global" });
    if (data.user) await logSecurityEvent("logout", { profileId: data.user.id, details: { scope: "all devices" } });
  }
  (await cookies()).delete(PUNCH_PROMPT_COOKIE);
  redirect("/login");
}
