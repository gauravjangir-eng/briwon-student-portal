import "server-only";
import { cache } from "react";
import type { createClient } from "@/lib/supabase/server";
import { settings } from "@/lib/queries";
import { todayInAcademy } from "@/lib/utils";
import { nextStep, reasons, urgency, type Reason, type ReportRow, type ReportRules } from "@/lib/student-report-rules";

type DB = Awaited<ReturnType<typeof createClient>>;

export type ReportEntry = { row: ReportRow; reasons: Reason[]; next: string | null; urgency: number };
export type StudentReport = {
  today: string;
  rules: ReportRules;
  entries: ReportEntry[];
  counts: { students: number; present: number; absent: number; notMarked: number; leave: number; pendingLeave: number; attention: number; followupsDue: number; noClass: number };
};

/**
 * Everything the dashboard alert and the Student Report tab show, from one admin-only database
 * function (one round trip for the whole academy). Cached per request, so the dashboard's alert and
 * its other panels share it.
 */
export const loadStudentReport = cache(async (supabase: DB): Promise<StudentReport> => {
  const today = todayInAcademy();
  const [{ data, error }, s] = await Promise.all([
    supabase.rpc("admin_student_report", { p_day: today }),
    settings(supabase).catch(() => null),
  ]);
  if (error) throw error;
  const set = s as { min_attendance_pct?: number | string | null; low_points_threshold?: number | null } | null;
  const rules: ReportRules = { today, minAttendance: Number(set?.min_attendance_pct ?? 75), lowPoints: Number(set?.low_points_threshold ?? 10) };
  const entries = ((data ?? []) as unknown as ReportRow[]).map((row) => {
    const rs = reasons(row, rules);
    return { row, reasons: rs, next: nextStep(row, rs), urgency: urgency(rs, row) };
  });
  const by = (st: ReportRow["today_status"]) => entries.filter((e) => e.row.today_status === st).length;
  return {
    today, rules, entries,
    counts: {
      students: entries.length,
      present: by("present") + by("late"),
      absent: by("absent"),
      notMarked: by("not_marked"),
      leave: by("leave"),
      noClass: by("no_class") + by("upcoming"),
      pendingLeave: entries.filter((e) => e.row.pending_leave_id).length,
      attention: entries.filter((e) => e.next).length,
      followupsDue: entries.filter((e) => e.reasons.some((r) => r.key === "followup_due")).length,
    },
  };
});
