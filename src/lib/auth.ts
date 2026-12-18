import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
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
  /** Admin without two-step sign-in while the academy requires it: only the Account page opens until it is set up */
  mfaSetupRequired: boolean;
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
  const hasMfa = aal?.nextLevel === "aal2";
  // Admins must use two-step sign-in unless an admin turned the rule off (Security page). Read only for
  // admins without it, from the shared settings cache, so it costs nothing on normal requests.
  let mfaSetupRequired = false;
  if (profile.role === "admin" && !hasMfa) {
    const { data: s } = await supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle();
    mfaSetupRequired = (s as { require_admin_mfa?: boolean } | null)?.require_admin_mfa === true;
  }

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
    hasMfa,
    username: profile.username ?? null,
    mustChangePassword: profile.must_change_password === true,
    mfaSetupRequired,
  } };
});

export const homeFor = (role: Role) => (role === "admin" ? "/admin" : role === "trainer" ? "/trainer" : "/student");

/** Pages an admin may open before setting up the required two-step sign-in. */
export const MFA_SETUP_PATHS = ["/account", "/mfa", "/set-password"];
export const MFA_SETUP_URL = "/account?mfa=required";

/** The page being rendered (set by the middleware); for a server action, the page it was sent from. */
async function currentPath() {
  return (await headers()).get("x-pathname") ?? "";
}

/** Server-side guard for pages and actions. Redirects when not allowed. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const { user, deviceBlocked } = await getAuthState();
  if (!user) redirect(deviceBlocked ? "/login?error=device" : "/login");
  if (user.mfaSetupRequired) {
    const path = await currentPath();
    if (!MFA_SETUP_PATHS.some((p) => path === p || path.startsWith(p + "/"))) redirect(MFA_SETUP_URL);
  }
  if (roles.length && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export async function requireStudent() {
  const user = await requireRole("student");
  if (!user.studentId) redirect("/account?missing=student");
  return user as CurrentUser & { studentId: string };
}

// ---------- Panel view (admin previews the student or mentor panel) ----------

/** Cookie holding "student:<id>" or "trainer:<id>" while an admin previews that panel. */
export const PANEL_VIEW_COOKIE = "briwon_panel_view";
export type PanelView = { kind: "student" | "trainer"; id: string; name: string; code: string | null; profileId: string | null };

/**
 * The panel an admin is previewing, or null. Only ever honoured for a signed-in admin, and only for
 * pages: server actions keep their own role checks, so a preview can look but never act for someone.
 */
export const getPanelView = cache(async (): Promise<PanelView | null> => {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return null;
  const raw = (await cookies()).get(PANEL_VIEW_COOKIE)?.value ?? "";
  const m = /^(student|trainer):([0-9a-f-]{36})$/i.exec(raw);
  if (!m) return null;
  const kind = m[1] as PanelView["kind"];
  const id = m[2]!;
  const supabase = await createClient();
  if (kind === "student") {
    const { data } = await supabase.from("students").select("full_name, student_code, profile_id").eq("id", id).maybeSingle();
    return data ? { kind, id, name: data.full_name, code: data.student_code, profileId: data.profile_id } : null;
  }
  const { data } = await supabase.from("trainers").select("full_name, trainer_code, profile_id").eq("id", id).maybeSingle();
  return data ? { kind, id, name: data.full_name, code: data.trainer_code, profileId: data.profile_id } : null;
});

/** Student pages: the signed-in student, or the student an admin is previewing (read-only). */
export async function requireStudentPage(): Promise<CurrentUser & { studentId: string; preview: boolean }> {
  const view = await getPanelView();
  if (view?.kind === "student") return { ...(await requireRole("admin")), fullName: view.name, studentId: view.id, preview: true };
  return { ...(await requireStudent()), preview: false };
}

/** Mentor pages: the signed-in mentor, or the mentor an admin is previewing (read-only). */
export async function requireTrainerPage(): Promise<CurrentUser & { preview: boolean }> {
  const view = await getPanelView();
  if (view?.kind === "trainer") return { ...(await requireRole("admin")), fullName: view.name, trainerId: view.id, preview: true };
  return { ...(await requireRole("trainer")), preview: false };
}

/** Profile id used while previewing someone who has no login yet: matches nobody's rows. */
const NO_PROFILE = "00000000-0000-0000-0000-000000000000";

export type Viewer = CurrentUser & { preview: boolean };

/**
 * Pages shared by several roles (notice board, calendar, library, support, academics …).
 * Normally the signed-in user. While an admin previews a student's or mentor's panel, it is that
 * person instead: their role, ids and profile id, so the page shows their view. Data the database
 * would only filter for them (RLS lets an admin read everything) must be filtered by the page with
 * `previewScope`. Server actions keep their own role checks, so the preview stays read-only.
 */
export async function requireViewer(...roles: Role[]): Promise<Viewer> {
  const view = await getPanelView();
  if (!view) return { ...(await requireRole(...roles)), preview: false };
  const admin = await requireRole("admin");
  if (roles.length && !roles.includes(view.kind)) redirect(homeFor(view.kind));
  return {
    ...admin,
    id: view.profileId ?? NO_PROFILE,
    role: view.kind,
    fullName: view.name,
    studentId: view.kind === "student" ? view.id : null,
    trainerId: view.kind === "trainer" ? view.id : null,
    preview: true,
  };
}

/**
 * The batches the previewed person belongs to (student: active or completed enrollments; mentor:
 * assigned batches), or null when not previewing (the database already filters for the real user).
 */
export async function previewScope(user: Viewer): Promise<{ batchIds: string[]; courseIds: string[]; studentIds: string[] } | null> {
  if (!user.preview) return null;
  const supabase = await createClient();
  const none = "00000000-0000-0000-0000-000000000000";
  const { data } = user.role === "student"
    ? await supabase.from("enrollments").select("batch_id, batches(course_id)").eq("student_id", user.studentId ?? none).in("status", ["active", "completed"])
    : await supabase.from("batch_trainers").select("batch_id, batches(course_id)").eq("trainer_id", user.trainerId ?? none);
  const rows = (data ?? []) as { batch_id: string; batches: { course_id: string } | { course_id: string }[] | null }[];
  const course = (b: (typeof rows)[number]["batches"]) => (Array.isArray(b) ? b[0]?.course_id : b?.course_id);
  const batchIds = [...new Set(rows.map((r) => r.batch_id))].concat(none);
  // Mentor: the students they teach (anyone enrolled in one of their batches); student: themselves.
  const { data: taught } = user.role === "trainer"
    ? await supabase.from("enrollments").select("student_id").in("batch_id", batchIds)
    : { data: [{ student_id: user.studentId ?? none }] };
  return {
    batchIds,
    courseIds: [...new Set(rows.map((r) => course(r.batches)).filter((c): c is string => !!c))].concat(none),
    studentIds: [...new Set((taught ?? []).map((t) => t.student_id))].concat(none),
  };
}
