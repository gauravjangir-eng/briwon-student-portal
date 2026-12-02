import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { currentDevice, type DeviceCheck } from "@/lib/device-server";

export type Role = "admin" | "trainer" | "student";

export type CurrentUser = {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  studentId: string | null;
  trainerId: string | null;
  /** Has a verified authenticator app (two-step sign-in) */
  hasMfa: boolean;
  /** Login username (null until the usernames migration is applied) */
  username: string | null;
  /** An admin generated this password: ask the person to choose their own */
  mustChangePassword: boolean;
};

type AuthState = { user: CurrentUser | null; deviceBlocked: boolean };

/**
 * One-device rule, checked on every request (students and mentors; admins are exempt in the database).
 * Errors other than an explicit "blocked" let the person in: a missing migration or a hiccup must not
 * lock the whole academy out.
 */
async function checkDevice(supabase: Awaited<ReturnType<typeof createClient>>): Promise<DeviceCheck | null> {
  const device = await currentDevice();
  const { data, error } = await supabase.rpc("claim_device", { p_device: device.hash ?? "", p_label: device.label, p_request: false });
  if (error) {
    if (error.code !== "PGRST202") console.error("[device check]", error.code);
    return null;
  }
  return data as DeviceCheck;
}

/** Reads the signed-in user (validated with Supabase Auth) and their profile. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => (await getAuthState()).user);

const getAuthState = cache(async (): Promise<AuthState> => {
  const none: AuthState = { user: null, deviceBlocked: false };
  if (!isSupabaseConfigured) return none;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return none;
  // Two-step sign-in set up but no code entered yet: not signed in as far as the portal is concerned
  // (the middleware sends the browser to /mfa; this also covers server actions and API routes).
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return none;

  // "*" so the page keeps working before the usernames migration adds its columns.
  // All in parallel (one round trip instead of three): this runs on every page.
  const [{ data: profile }, device, { data: student }, { data: trainer }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    checkDevice(supabase),
    supabase.from("students").select("id").eq("profile_id", user.id).maybeSingle(),
    supabase.from("trainers").select("id").eq("profile_id", user.id).maybeSingle(),
  ]);
  if (!profile || !profile.is_active) return none;
  if (device === "blocked" && profile.role !== "admin") return { user: null, deviceBlocked: true };

  const studentId = profile.role === "student" ? (student?.id ?? null) : null;
  const trainerId = profile.role === "trainer" ? (trainer?.id ?? null) : null;

  return { deviceBlocked: false, user: {
    id: user.id,
    email: profile.email,
    role: profile.role as Role,
    fullName: profile.full_name || profile.email,
    studentId,
    trainerId,
    hasMfa: (user.factors ?? []).some((f) => f.status === "verified"),
    username: profile.username ?? null,
    mustChangePassword: profile.must_change_password === true,
  } };
});

export const homeFor = (role: Role) => (role === "admin" ? "/admin" : role === "trainer" ? "/trainer" : "/student");

/** Server-side guard for pages and actions. Redirects when not allowed. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const { user, deviceBlocked } = await getAuthState();
  if (!user) redirect(deviceBlocked ? "/login?error=device" : "/login");
  if (roles.length && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export async function requireStudent() {
  const user = await requireRole("student");
  if (!user.studentId) redirect("/account?missing=student");
  return user as CurrentUser & { studentId: string };
}
