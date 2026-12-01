import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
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

/** Reads the signed-in user (validated with Supabase Auth) and their profile. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  // Two-step sign-in set up but no code entered yet: not signed in as far as the portal is concerned
  // (the middleware sends the browser to /mfa; this also covers server actions and API routes).
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile || !profile.is_active) return null;

  let studentId: string | null = null;
  let trainerId: string | null = null;
  if (profile.role === "student") {
    const { data } = await supabase.from("students").select("id").eq("profile_id", user.id).maybeSingle();
    studentId = data?.id ?? null;
  } else if (profile.role === "trainer") {
    const { data } = await supabase.from("trainers").select("id").eq("profile_id", user.id).maybeSingle();
    trainerId = data?.id ?? null;
  }

  return {
    id: user.id,
    email: profile.email,
    role: profile.role as Role,
    fullName: profile.full_name || profile.email,
    studentId,
    trainerId,
    hasMfa: (user.factors ?? []).some((f) => f.status === "verified"),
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

export type SignInProblem = "no_session_cookie" | "session_rejected" | "sign_in_code_needed" | "profile_missing_or_inactive" | "supabase_not_configured";

/**
 * Explains, as a short code, why getCurrentUser() returned null for this request. Used only to tell a
 * signed-out caller what to fix; it grants nothing and never returns cookie, token or profile values.
 */
export async function diagnoseSignIn(): Promise<SignInProblem> {
  if (!isSupabaseConfigured) return "supabase_not_configured";
  const jar = await cookies();
  if (!jar.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))) return "no_session_cookie";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "session_rejected";
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return "sign_in_code_needed";
  return "profile_missing_or_inactive";
}
