import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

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
};

/**
 * Reads the signed-in user and their profile. Cached per request.
 *
 * Speed: the session token is checked with `getClaims()`, which verifies the JWT signature locally
 * (Supabase's public signing keys are fetched once and cached) instead of a round trip to Supabase Auth
 * on every page. Projects still on the legacy shared secret fall back to the same server check as
 * before, so this is never less safe. The profile, student and trainer rows come back in one query.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (error || !claims?.sub) return null;
  // Two-step sign-in set up but no code entered yet: not signed in as far as the portal is concerned
  // (the middleware sends the browser to /mfa; this also covers server actions and API routes).
  // Read from the session, no network call.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email, is_active, students!students_profile_id_fkey(id), trainers!trainers_profile_id_fkey(id)")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!profile || !profile.is_active) return null;

  const one = (v: { id: string } | { id: string }[] | null | undefined) => (Array.isArray(v) ? v[0]?.id : v?.id) ?? null;
  const role = profile.role as Role;

  return {
    id: claims.sub,
    email: profile.email,
    role,
    fullName: profile.full_name || profile.email,
    studentId: role === "student" ? one(profile.students) : null,
    trainerId: role === "trainer" ? one(profile.trainers) : null,
    // nextLevel is aal2 only when the user has a verified authenticator
    hasMfa: aal?.nextLevel === "aal2",
  };
});

export const homeFor = (role: Role) => (role === "admin" ? "/admin" : role === "trainer" ? "/trainer" : "/student");

/** Server-side guard for pages and actions. Redirects when not allowed. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export async function requireStudent() {
  const user = await requireRole("student");
  if (!user.studentId) redirect("/account?missing=student");
  return user as CurrentUser & { studentId: string };
}
