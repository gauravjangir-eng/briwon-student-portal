import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { academyLocalToIso, formatCurrency, formatTime, todayInAcademy } from "@/lib/utils";

/**
 * The daily report (Admin → Reports → Daily report, and "aaj ki report" in Briwon AI).
 * Read-only, with the signed-in person's own session, so Row Level Security decides what is counted:
 * an admin sees the whole academy, a mentor only their own batches (and no fees).
 */
type DB = Awaited<ReturnType<typeof createClient>>;

export type DailySession = {
  id: string; title: string; batch: string; startsAt: string; status: string;
  enrolled: number; present: number; late: number; absent: number; excused: number; notMarked: number;
  absentNames: string[];
};

export type DailyReport = {
  day: string;
  sessions: DailySession[];
  totals: { present: number; late: number; absent: number; excused: number; notMarked: number; marked: number; rate: number | null };
  blockedCheckIns: number;
  admissions: { name: string; code: string | null }[];
  payments: { count: number; total: number; byMethod: Record<string, number> } | null;
  submissions: { received: number; late: number; pendingReview: number };
  leave: { requested: number; pending: number };
  corrections: { pending: number };
  points: { awarded: number; deducted: number };
  referrals: number;
  overdueFees: number | null;
};

const head = { count: "exact" as const, head: true };

/** "2026-12-04" when valid, otherwise today in academy time. Future dates are not allowed. */
export function reportDay(value: unknown): string {
  const today = todayInAcademy();
  const v = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : today;
  return v > today ? today : v;
}

export function shiftDay(day: string, by: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export async function loadDailyReport(supabase: DB, day: string, opts: { money: boolean }): Promise<DailyReport> {
  const from = academyLocalToIso(day, "00:00");
  const to = new Date(new Date(academyLocalToIso(day, "00:00")).getTime() + 86400000).toISOString();

  const { data: sessionRows } = await supabase.from("class_sessions").select("id, title, starts_at, status, batch_id, batches(code)")
    .gte("starts_at", from).lt("starts_at", to).order("starts_at").limit(100);
  const sessions = sessionRows ?? [];
  const sessionIds = sessions.map((s) => s.id);
  const batchIds = [...new Set(sessions.map((s) => s.batch_id))];

  const [att, roster, attempts, admissions, payments, received, lateSubs, pendingReview, leaveNew, leavePending, corrections, points, referrals, overdue] = await Promise.all([
    sessionIds.length ? supabase.from("attendance").select("session_id, student_id, status").in("session_id", sessionIds) : Promise.resolve({ data: [] as { session_id: string; student_id: string; status: string }[] }),
    batchIds.length ? supabase.from("enrollments").select("batch_id, students(id, full_name)").in("batch_id", batchIds).eq("status", "active") : Promise.resolve({ data: [] as { batch_id: string; students: { id: string; full_name: string } | null }[] }),
    supabase.from("check_in_attempts").select("id", head).gte("attempted_at", from).lt("attempted_at", to).neq("result", "ok"),
    supabase.from("students").select("full_name, student_code").eq("admission_date", day).is("archived_at", null).order("full_name").limit(50),
    opts.money ? supabase.from("payment_records").select("amount, method").eq("paid_on", day).eq("is_void", false) : Promise.resolve(null),
    supabase.from("submissions").select("id", head).gte("submitted_at", from).lt("submitted_at", to),
    supabase.from("submissions").select("id", head).gte("submitted_at", from).lt("submitted_at", to).eq("is_late", true),
    supabase.from("submissions").select("id", head).in("status", ["submitted", "late", "under_review"]),
    supabase.from("leave_requests").select("id", head).gte("created_at", from).lt("created_at", to),
    supabase.from("leave_requests").select("id", head).eq("status", "pending"),
    supabase.from("attendance_correction_requests").select("id", head).eq("status", "pending"),
    supabase.from("points_transactions").select("points").gte("created_at", from).lt("created_at", to).limit(5000),
    supabase.from("referrals").select("id", head).gte("created_at", from).lt("created_at", to),
    opts.money ? supabase.from("fees").select("id", head).eq("status", "overdue") : Promise.resolve(null),
  ]);

  const marks = att.data ?? [];
  const people = new Map<string, { id: string; full_name: string }[]>();
  for (const r of roster.data ?? []) if (r.students) people.set(r.batch_id, [...(people.get(r.batch_id) ?? []), r.students]);

  const totals = { present: 0, late: 0, absent: 0, excused: 0, notMarked: 0, marked: 0, rate: null as number | null };
  const out: DailySession[] = sessions.map((s) => {
    const list = people.get(s.batch_id) ?? [];
    const mine = marks.filter((m) => m.session_id === s.id);
    const by = (st: string) => mine.filter((m) => m.status === st).length;
    const markedIds = new Set(mine.map((m) => m.student_id));
    const names = new Map(list.map((p) => [p.id, p.full_name]));
    const row: DailySession = {
      id: s.id, title: s.title, batch: s.batches?.code ?? "", startsAt: s.starts_at, status: s.status,
      enrolled: list.length, present: by("present"), late: by("late"), absent: by("absent"), excused: by("excused"),
      notMarked: s.status === "cancelled" ? 0 : list.filter((p) => !markedIds.has(p.id)).length,
      absentNames: mine.filter((m) => m.status === "absent").map((m) => names.get(m.student_id) ?? "Student").sort(),
    };
    if (s.status !== "cancelled") {
      totals.present += row.present; totals.late += row.late; totals.absent += row.absent; totals.excused += row.excused; totals.notMarked += row.notMarked;
    }
    return row;
  });
  totals.marked = totals.present + totals.late + totals.absent + totals.excused;
  totals.rate = totals.marked ? Math.round(((totals.present + totals.late) * 100) / totals.marked) : null;

  let money: DailyReport["payments"] = null;
  if (payments && !payments.error) {
    const rows = payments.data ?? [];
    const byMethod: Record<string, number> = {};
    for (const p of rows) byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount);
    money = { count: rows.length, total: rows.reduce((s, p) => s + Number(p.amount), 0), byMethod };
  }
  const pts = points.error ? [] : points.data ?? [];

  return {
    day,
    sessions: out,
    totals,
    blockedCheckIns: attempts.count ?? 0,
    admissions: (admissions.data ?? []).map((a) => ({ name: a.full_name, code: a.student_code })),
    payments: money,
    submissions: { received: received.count ?? 0, late: lateSubs.count ?? 0, pendingReview: pendingReview.count ?? 0 },
    leave: { requested: leaveNew.count ?? 0, pending: leavePending.count ?? 0 },
    corrections: { pending: corrections.count ?? 0 },
    points: { awarded: pts.filter((p) => p.points > 0).reduce((s, p) => s + p.points, 0), deducted: pts.filter((p) => p.points < 0).reduce((s, p) => s - p.points, 0) },
    referrals: referrals.error ? 0 : referrals.count ?? 0,
    overdueFees: overdue && !overdue.error ? overdue.count ?? 0 : null,
  };
}

/** The report as short Markdown, for Briwon AI (and read aloud on voice questions). */
export function dailyReportText(r: DailyReport, label: string): string {
  const lines: string[] = [`**Daily report — ${label}**`, ""];
  const live = r.sessions.filter((s) => s.status !== "cancelled");
  if (!live.length) lines.push("- Classes: none scheduled");
  else {
    lines.push(`- Classes: ${live.length}${r.sessions.length > live.length ? ` (+${r.sessions.length - live.length} cancelled)` : ""}`);
    lines.push(`- Attendance: ${r.totals.present} present, ${r.totals.late} late, ${r.totals.absent} absent${r.totals.excused ? `, ${r.totals.excused} on leave` : ""}${r.totals.notMarked ? `, **${r.totals.notMarked} not marked yet**` : ""}${r.totals.rate != null ? ` (${r.totals.rate}% attended)` : ""}`);
    for (const s of live) if (s.absentNames.length) lines.push(`- Absent in ${s.batch} (${formatTime(s.startsAt)}): ${s.absentNames.slice(0, 10).join(", ")}${s.absentNames.length > 10 ? ` +${s.absentNames.length - 10} more` : ""}`);
  }
  if (r.blockedCheckIns) lines.push(`- Blocked check-ins (wrong WiFi / location): ${r.blockedCheckIns}`);
  lines.push(`- New admissions: ${r.admissions.length}${r.admissions.length ? ` (${r.admissions.slice(0, 5).map((a) => a.name).join(", ")}${r.admissions.length > 5 ? "…" : ""})` : ""}`);
  if (r.payments) lines.push(`- Fees collected: ${formatCurrency(r.payments.total)} from ${r.payments.count} payment(s)`);
  if (r.overdueFees != null) lines.push(`- Overdue fee records: ${r.overdueFees}`);
  lines.push(`- Assignments submitted: ${r.submissions.received}${r.submissions.late ? ` (${r.submissions.late} late)` : ""} · waiting for review: ${r.submissions.pendingReview}`);
  lines.push(`- Leave requests: ${r.leave.requested} new · ${r.leave.pending} pending`);
  if (r.corrections.pending) lines.push(`- Attendance corrections pending: ${r.corrections.pending}`);
  if (r.points.awarded || r.points.deducted) lines.push(`- Points: +${r.points.awarded} awarded, −${r.points.deducted} deducted`);
  if (r.referrals) lines.push(`- New referrals: ${r.referrals}`);
  return lines.join("\n");
}
