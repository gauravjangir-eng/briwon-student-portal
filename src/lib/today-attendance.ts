import "server-only";
import { attendanceSummary, settings, type Supa } from "@/lib/queries";
import { academyLocalToIso, formatDate, todayInAcademy } from "@/lib/utils";
import type { RecentMark, TodaySession } from "@/app/(portal)/student/today-attendance";

/**
 * Everything the "Mark Today's Attendance" card needs, for the dashboard, its popup and the
 * Attendance page. Same rules as the Timetable page; the check-in itself is validated on the server.
 */
export async function loadTodayAttendance(supabase: Supa, studentId: string, batchId: string) {
  const now = new Date().toISOString();
  const today = todayInAcademy();
  const [st, sum, { data: todays }, { data: recent }, { data: upcoming }] = await Promise.all([
    settings(supabase),
    attendanceSummary(supabase, studentId, batchId),
    supabase.from("class_sessions").select("id, title, starts_at, ends_at, location, status, modules(title)").eq("batch_id", batchId)
      .gte("starts_at", academyLocalToIso(today, "00:00")).lte("starts_at", academyLocalToIso(today, "23:59")).order("starts_at"),
    supabase.from("attendance").select("status, check_in_at, class_sessions(title, starts_at)").eq("student_id", studentId)
      .order("created_at", { ascending: false }).limit(5),
    supabase.from("class_sessions").select("id, title, starts_at").eq("batch_id", batchId).gte("ends_at", now).neq("status", "cancelled").order("starts_at").limit(3),
  ]);
  const { data: todayMarks } = todays?.length
    ? await supabase.from("attendance").select("session_id, status, check_in_at").eq("student_id", studentId).in("session_id", todays.map((t) => t.id))
    : { data: [] };

  const marks = new Map((todayMarks ?? []).map((m) => [m.session_id, m]));
  const nowMs = Date.now();
  const openBefore = st.checkin_opens_before_min * 60000;
  const sessions: TodaySession[] = (todays ?? []).map((s) => {
    const start = new Date(s.starts_at).getTime();
    const opens = start - openBefore;
    const window: TodaySession["window"] = s.status === "cancelled" ? "cancelled"
      : s.status === "scheduled" && nowMs >= opens && nowMs <= new Date(s.ends_at).getTime() ? "open"
        : nowMs < opens && s.status === "scheduled" ? "upcoming" : "ended";
    const m = marks.get(s.id);
    return { id: s.id, title: s.title, starts_at: s.starts_at, ends_at: s.ends_at, location: s.location, module: s.modules?.title ?? null, window, opensAt: new Date(opens).toISOString(), mine: m ? { status: m.status, check_in_at: m.check_in_at } : null };
  });
  const nextClass = upcoming?.find((s) => !sessions.some((t) => t.id === s.id)) ?? null;

  return {
    dateLabel: formatDate(new Date(), { weekday: "long", day: "2-digit", month: "short", year: undefined }),
    sessions,
    next: nextClass ? { title: nextClass.title, starts_at: nextClass.starts_at } : null,
    totals: sum ? { pct: sum.pct, present: sum.present, late: sum.late, absent: sum.absent, excused: sum.excused, total: sum.total } : null,
    needsLocation: st.checkin_network_mode !== "wifi",
    wifiRequired: (st.checkin_network_mode ?? "off") !== "off",
    recent: (recent ?? []).map((r): RecentMark => ({ status: r.status, check_in_at: r.check_in_at, title: r.class_sessions?.title ?? "Class", starts_at: r.class_sessions?.starts_at ?? null })),
  };
}

export type TodayAttendanceData = Awaited<ReturnType<typeof loadTodayAttendance>>;
