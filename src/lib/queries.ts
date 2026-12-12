import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/lib/auth";
import { sharedCache } from "@/lib/shared-cache";
import type { Tables } from "@/lib/database.types";

export type Supa = Awaited<ReturnType<typeof createClient>>;

export async function courseOptions(supabase: Supa, activeOnly = true) {
  let q = supabase.from("courses").select("id, code, name").order("name");
  if (activeOnly) q = q.eq("status", "active");
  const { data } = await q;
  return data ?? [];
}

/** Batches visible to the user. Trainers get only assigned batches. */
export async function batchOptions(supabase: Supa, user: CurrentUser) {
  if (user.role === "trainer") {
    const { data } = await supabase
      .from("batch_trainers")
      .select("batches(id, code, name, course_id, status, courses(name))")
      .eq("trainer_id", user.trainerId ?? "00000000-0000-0000-0000-000000000000");
    return (data ?? []).map((r) => r.batches).filter(Boolean).flat() as { id: string; code: string; name: string; course_id: string; status: string; courses: { name: string } | null }[];
  }
  const { data } = await supabase.from("batches").select("id, code, name, course_id, status, courses(name)").order("start_date", { ascending: false });
  return data ?? [];
}

/** Trainers assigned to the given batches (for mentor pickers) */
export async function batchTrainers(supabase: Supa, batchIds: string[]) {
  if (!batchIds.length) return [];
  const { data } = await supabase.from("batch_trainers").select("batch_id, trainer_id, trainers(full_name)").in("batch_id", batchIds);
  return (data ?? []).map((r) => ({ batch_id: r.batch_id, trainer_id: r.trainer_id, full_name: r.trainers?.full_name ?? "Trainer" }));
}

/**
 * Academy settings (the same row for everyone). Kept in memory for 30 seconds per server instance,
 * because nearly every page reads it; a save clears it (see clearSettingsCache). The check-in rules
 * themselves are always read fresh inside the database, so a short delay here never lets a wrong
 * check-in through.
 */
const settingsCache = sharedCache<Tables<"academy_settings">>(30_000);
export async function settings(supabase: Supa) {
  const data = await settingsCache.get(async () => (await supabase.from("academy_settings").select("*").eq("id", 1).single()).data);
  return data!;
}
/** Settings read straight from the database (admin Settings page, right after a save). */
export async function freshSettings(supabase: Supa) {
  settingsCache.clear();
  return settings(supabase);
}
export const clearSettingsCache = () => settingsCache.clear();

export type Eligibility = {
  enrollment_id: string; student_id: string; eligible: boolean; grade: string; overall_pct: number;
  checks: { key: string; label: string; met: boolean; value?: number | null; detail: string }[];
  metrics: {
    attendance: { pct: number; total: number; present: number; late: number; absent: number; excused: number; unmarked: number };
    assignment_on_time_pct: number; required_assignments: number; assignment_avg_pct: number; mini_projects_submitted: number;
    capstone_pct: number | null; project_avg_pct: number; final_assessment_pct: number | null; fee_status: string | null; fee_balance: number;
  };
};

export async function eligibilityFor(supabase: Supa, enrollmentId: string) {
  const { data, error } = await supabase.rpc("certificate_eligibility", { p_enrollment: enrollmentId });
  if (error) return null;
  return data as unknown as Eligibility;
}

export type AttendanceSummary = { total: number; present: number; late: number; absent: number; excused: number; unmarked: number; pct: number; late_weight: number };

export async function attendanceSummary(supabase: Supa, studentId: string, batchId: string) {
  const { data } = await supabase.rpc("attendance_summary", { p_student: studentId, p_batch: batchId });
  return data as unknown as AttendanceSummary | null;
}

export function pageParams(sp: Record<string, string | undefined>, pageSize = 20) {
  const page = Math.max(1, Number(sp.page) || 1);
  return { page, pageSize, from: (page - 1) * pageSize, to: page * pageSize - 1 };
}

/** Escape user search text for PostgREST ilike/or filters */
export function searchTerm(q: string | undefined) {
  if (!q) return null;
  const t = q.replace(/[%_,()\\*:"']/g, " ").trim();
  return t ? t : null;
}

/** The student's current (active, else most recent) enrollment. */
export async function currentEnrollment(supabase: Supa, studentId: string) {
  const { data } = await supabase.from("enrollments")
    .select("id, status, batch_id, course_id, batches(id, code, name, class_start_time, class_end_time, schedule_days, location, end_date, status), courses(name)")
    .eq("student_id", studentId).in("status", ["active", "completed"]).order("status").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}

/** Points summary and recent history for one student (access checked in the database). */
export async function pointsFor(supabase: Supa, studentId: string, limit = 200) {
  const [{ data: summary }, { data: rows }] = await Promise.all([
    supabase.from("student_points_summary").select("balance, earned, deducted, corrections").eq("student_id", studentId).maybeSingle(),
    supabase.rpc("points_history", { p_student: studentId, p_limit: limit }),
  ]);
  return {
    summary: { balance: summary?.balance ?? 0, earned: summary?.earned ?? 0, deducted: summary?.deducted ?? 0, corrections: summary?.corrections ?? 0 },
    rows: rows ?? [],
  };
}

/** The student's placements: their own via my_placements(), or (admin preview) read for that student. */
export function placementsOf(supabase: Supa, studentId: string, preview: boolean) {
  if (!preview) return supabase.rpc("my_placements");
  return supabase.from("placements").select("id, company, job_role, status, offer_status, applied_on, offer_details, outcome, updated_at")
    .eq("student_id", studentId).order("updated_at", { ascending: false });
}

/**
 * Admin preview of a student's exam attempts, shaped like my_exam_attempts(): marks only once the
 * student can see them (same rule as results_visible() in the database).
 */
export async function previewExamAttempts(supabase: Supa, studentId: string, examId?: string) {
  let q = supabase.from("exam_attempts")
    .select("id, exam_id, attempt_no, status, started_at, deadline_at, submitted_at, auto_submitted, total_score, max_score, feedback, exams(results_mode, results_released_at, pass_pct)")
    .eq("student_id", studentId).order("started_at", { ascending: false });
  if (examId) q = q.eq("exam_id", examId);
  const { data, error } = await q;
  return {
    error,
    data: (data ?? []).map((a) => {
      const e = (Array.isArray(a.exams) ? a.exams[0] : a.exams) as { results_mode: string; results_released_at: string | null; pass_pct: number } | null;
      const visible = a.status === "evaluated" && !!e && (e.results_mode === "auto" || e.results_released_at !== null);
      return {
        attempt_id: a.id, exam_id: a.exam_id, attempt_no: a.attempt_no, status: a.status, started_at: a.started_at, deadline_at: a.deadline_at,
        submitted_at: a.submitted_at, auto_submitted: a.auto_submitted, results_visible: visible,
        total_score: visible ? a.total_score : null, max_score: a.max_score,
        passed: visible && e ? Number(a.total_score) >= Number(a.max_score) * Number(e.pass_pct) / 100 : null,
        feedback: visible ? a.feedback : null,
      };
    }),
  };
}
