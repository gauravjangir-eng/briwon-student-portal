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

/**
 * Reads the signed-in user and their profile. Cached per request.
 *
 * Speed: the session token is checked with `getClaims()`, which verifies the JWT signature locally
 * (Supabase's public signing keys are fetched once and cached) instead of a round trip to Supabase Auth
 * on every page. Projects still on the legacy shared secret fall back to the same server check as
 * before, so this is never less safe. The profile (with student and trainer ids) and the one-device
 * check run in parallel.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => (await getAuthState()).user);

const getAuthState = cache(async (): Promise<AuthState> => {
  const none: AuthState = { user: null, deviceBlocked: false };
  if (!isSupabaseConfigured) return none;
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (error || !claims?.sub) return none;
  // Two-step sign-in set up but no code entered yet: not signed in as far as the portal is concerned
  // (the middleware sends the browser to /mfa; this also covers server actions and API routes).
  // Read from the session, no network call.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return none;

  // "*" so the page keeps working before the usernames migration adds its columns.
  const [{ data: profile }, device] = await Promise.all([
    supabase
      .from("profiles")
      .select("*, students!students_profile_id_fkey(id), trainers!trainers_profile_id_fkey(id)")
      .eq("id", claims.sub)
      .maybeSingle(),
    checkDevice(supabase),
  ]);
  if (!profile || !profile.is_active) return none;
  if (device === "blocked" && profile.role !== "admin") return { user: null, deviceBlocked: true };

  const one = (v: { id: string } | { id: string }[] | null | undefined) => (Array.isArray(v) ? v[0]?.id : v?.id) ?? null;
  const role = profile.role as Role;

  return { deviceBlocked: false, user: {
    id: claims.sub,
    email: profile.email,
    role,
    fullName: profile.full_name || profile.email,
    studentId: role === "student" ? one(profile.students) : null,
    trainerId: role === "trainer" ? one(profile.trainers) : null,
    // nextLevel is aal2 only when the user has a verified authenticator
    hasMfa: aal?.nextLevel === "aal2",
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
