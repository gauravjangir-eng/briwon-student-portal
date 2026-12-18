import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { ACADEMY_TZ, todayInAcademy } from "@/lib/utils";
import { settings } from "@/lib/queries";

/**
 * Read-only queries behind the admin dashboard and the AI assistant's metrics summary.
 * Everything runs with the signed-in admin's session, so Row Level Security still applies.
 * Each loader throws on a database error; the dashboard shows an error card for that section only.
 */
type DB = Awaited<ReturnType<typeof createClient>>;

const DAY = 86400000;
const head = { count: "exact" as const, head: true };

function check<T extends { error: { message: string } | null }>(r: T, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
}

/** Reads every row of a query in pages of 1000 (the API's row limit). Stops after 20 000 rows. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await build(page * 1000, page * 1000 + 999);
    if (error) throw new Error(`${what}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const monthKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: ACADEMY_TZ }).format(d).slice(0, 7);
const monthLabel = (key: string) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));

/** The last `n` months (oldest first) as YYYY-MM keys in academy time. */
function lastMonths(n: number) {
  const [y, m] = monthKey(new Date()).split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export type Kpis = {
  totalStudents: number; activeStudents: number; activeTrainers: number; activeCourses: number;
  runningBatches: number; pendingAssignmentReviews: number; pendingProjectReviews: number;
};

export async function loadKpis(supabase: DB): Promise<Kpis> {
  const [students, active, trainers, courses, batches, subs, projects] = await Promise.all([
    supabase.from("students").select("id", head).is("archived_at", null),
    supabase.from("students").select("id", head).is("archived_at", null).eq("status", "active"),
    supabase.from("trainers").select("id", head).eq("status", "active"),
    supabase.from("courses").select("id", head).eq("status", "active"),
    supabase.from("batches").select("id", head).eq("status", "active"),
    supabase.from("submissions").select("id", head).in("status", ["submitted", "late", "under_review"]),
    supabase.from("project_submissions").select("id", head).in("status", ["submitted", "under_review"]),
  ]);
  [students, active, trainers, courses, batches, subs, projects].forEach((r) => check(r, "Counts"));
  return {
    totalStudents: students.count ?? 0, activeStudents: active.count ?? 0, activeTrainers: trainers.count ?? 0,
    activeCourses: courses.count ?? 0, runningBatches: batches.count ?? 0,
    pendingAssignmentReviews: subs.count ?? 0, pendingProjectReviews: projects.count ?? 0,
  };
}

/** New admissions per month for the last 12 months (by admission date). */
export async function loadAdmissions(supabase: DB) {
  const months = lastMonths(12);
  const rows = await fetchAll<{ admission_date: string }>((f, t) => supabase.from("students").select("admission_date").gte("admission_date", `${months[0]}-01`).range(f, t), "Admissions");
  const per = new Map(months.map((m) => [m, 0]));
  for (const r of rows) { const k = r.admission_date.slice(0, 7); if (per.has(k)) per.set(k, per.get(k)! + 1); }
  const series = months.map((m) => ({ label: monthLabel(m), value: per.get(m)! }));
  const total = series.reduce((s, p) => s + p.value, 0);
  const thisMonth = series.at(-1)!.value;
  const lastMonth = series.at(-2)!.value;
  return { series, total, thisMonth, lastMonth };
}

/** Weekly attendance rate (present + late out of all marks) for the last 8 weeks, plus 30-day status counts. */
export async function loadAttendance(supabase: DB) {
  const now = Date.now();
  const since = new Date(now - 56 * DAY).toISOString();
  const rows = await fetchAll<{ status: string; class_sessions: { starts_at: string } | null }>(
    (f, t) => supabase.from("attendance").select("status, class_sessions!inner(starts_at)").gte("class_sessions.starts_at", since).lte("class_sessions.starts_at", new Date(now).toISOString()).range(f, t),
    "Attendance",
  );
  const weeks = Array.from({ length: 8 }, () => ({ attended: 0, total: 0 }));
  const last30: Record<string, number> = {};
  for (const r of rows) {
    const at = r.class_sessions ? new Date(r.class_sessions.starts_at).getTime() : NaN;
    if (Number.isNaN(at)) continue;
    const idx = 7 - Math.min(7, Math.floor((now - at) / (7 * DAY)));
    const w = weeks[idx]!;
    w.total++;
    if (r.status === "present" || r.status === "late") w.attended++;
    if (now - at <= 30 * DAY) last30[r.status] = (last30[r.status] ?? 0) + 1;
  }
  const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: ACADEMY_TZ });
  const series = weeks.map((w, i) => ({
    label: fmt.format(new Date(now - (7 - i) * 7 * DAY)),
    value: w.total ? Math.round((w.attended * 100) / w.total) : null,
  }));
  const total30 = Object.values(last30).reduce((a, b) => a + b, 0);
  const rate30 = total30 ? Math.round((((last30.present ?? 0) + (last30.late ?? 0)) * 100) / total30) : null;
  return { series, last30, total30, rate30, hasData: rows.length > 0 };
}

/** Fee totals and money received per month (valid payments only) for the last 6 months. */
export async function loadFees(supabase: DB) {
  const months = lastMonths(6);
  const [fees, payments] = await Promise.all([
    fetchAll<{ total_amount: number; amount_paid: number; waived_amount: number; status: string }>((f, t) => supabase.from("fees").select("total_amount, amount_paid, waived_amount, status").range(f, t), "Fees"),
    fetchAll<{ amount: number; paid_on: string }>((f, t) => supabase.from("payment_records").select("amount, paid_on").eq("is_void", false).gte("paid_on", `${months[0]}-01`).range(f, t), "Payments"),
  ]);
  const billed = fees.reduce((s, f) => s + Number(f.total_amount), 0);
  const collected = fees.reduce((s, f) => s + Number(f.amount_paid), 0);
  const waived = fees.reduce((s, f) => s + Number(f.waived_amount), 0);
  const outstanding = Math.max(0, billed - collected - waived);
  const byStatus = fees.reduce<Record<string, number>>((m, f) => ((m[f.status] = (m[f.status] ?? 0) + 1), m), {});
  const per = new Map(months.map((m) => [m, 0]));
  for (const p of payments) { const k = p.paid_on.slice(0, 7); if (per.has(k)) per.set(k, per.get(k)! + Number(p.amount)); }
  return {
    billed, collected, waived, outstanding, byStatus, records: fees.length,
    monthly: months.map((m) => ({ label: monthLabel(m), value: Math.round(per.get(m)!) })),
  };
}

/** Submissions received for published assignments whose deadline has passed. */
export async function loadAssignmentCompletion(supabase: DB) {
  const [assignments, enrollments] = await Promise.all([
    fetchAll<{ id: string; batch_id: string }>((f, t) => supabase.from("assignments").select("id, batch_id").eq("status", "published").lt("deadline", new Date().toISOString()).range(f, t), "Assignments"),
    fetchAll<{ batch_id: string }>((f, t) => supabase.from("enrollments").select("batch_id").eq("status", "active").range(f, t), "Enrollments"),
  ]);
  const perBatch = enrollments.reduce<Record<string, number>>((m, e) => ((m[e.batch_id] = (m[e.batch_id] ?? 0) + 1), m), {});
  const expected = assignments.reduce((s, a) => s + (perBatch[a.batch_id] ?? 0), 0);
  let submitted = 0;
  if (assignments.length) {
    const ids = assignments.map((a) => a.id);
    for (let i = 0; i < ids.length; i += 200) {
      const r = check(await supabase.from("submissions").select("id", head).in("assignment_id", ids.slice(i, i + 200)).not("submitted_at", "is", null), "Submissions");
      submitted += r.count ?? 0;
    }
  }
  return { assignments: assignments.length, expected, submitted: Math.min(submitted, expected), rate: expected ? Math.round((Math.min(submitted, expected) * 100) / expected) : null };
}

/** Enrollment outcomes and certificates. */
export async function loadProgress(supabase: DB) {
  const months = lastMonths(6);
  const [enrollments, certs] = await Promise.all([
    fetchAll<{ status: string }>((f, t) => supabase.from("enrollments").select("status").range(f, t), "Enrollments"),
    fetchAll<{ status: string; approved_at: string | null }>((f, t) => supabase.from("certificates").select("status, approved_at").range(f, t), "Certificates"),
  ]);
  const enrollmentCounts = enrollments.reduce<Record<string, number>>((m, e) => ((m[e.status] = (m[e.status] ?? 0) + 1), m), {});
  const certCounts = certs.reduce<Record<string, number>>((m, c) => ((m[c.status] = (m[c.status] ?? 0) + 1), m), {});
  const per = new Map(months.map((m) => [m, 0]));
  for (const c of certs) {
    if (c.status !== "approved" || !c.approved_at) continue;
    const k = monthKey(new Date(c.approved_at));
    if (per.has(k)) per.set(k, per.get(k)! + 1);
  }
  return {
    enrollmentCounts, enrollments: enrollments.length, certCounts,
    certMonthly: months.map((m) => ({ label: monthLabel(m), value: per.get(m)! })),
  };
}

export async function loadUpcomingSessions(supabase: DB, limit = 6) {
  const r = check(await supabase.from("class_sessions")
    .select("id, title, starts_at, ends_at, location, meeting_url, batches(code, name), trainers(full_name)")
    .eq("status", "scheduled").gte("ends_at", new Date().toISOString())
    .order("starts_at", { ascending: true }).limit(limit), "Upcoming sessions");
  return r.data ?? [];
}

export async function loadRecentActivity(supabase: DB, limit = 8) {
  const r = check(await supabase.from("audit_logs").select("id, actor_id, action, entity, created_at").order("created_at", { ascending: false }).limit(limit), "Activity");
  const rows = r.data ?? [];
  const ids = [...new Set(rows.map((x) => x.actor_id).filter(Boolean))] as string[];
  const actors = ids.length ? (await supabase.from("profiles").select("id, full_name, email").in("id", ids)).data ?? [] : [];
  const name = new Map(actors.map((a) => [a.id, a.full_name || a.email]));
  return rows.map((x) => ({ ...x, actor: x.actor_id ? name.get(x.actor_id) ?? "A user" : "System" }));
}

export type Alert = { key: string; count: number; label: string; href: string; tone: "amber" | "red" | "blue" };

/** Work waiting for an admin. Only items with a count above zero are returned. */
export async function loadAlerts(supabase: DB): Promise<Alert[]> {
  const [corrections, leave, subs, projects, certs, overdue, points, devices, courseBatches, checkin, networks, joins, lowPoints] = await Promise.all([
    supabase.from("attendance_correction_requests").select("id", head).eq("status", "pending"),
    supabase.from("leave_requests").select("id", head).eq("status", "pending"),
    supabase.from("submissions").select("id", head).in("status", ["submitted", "late", "under_review"]),
    supabase.from("project_submissions").select("id", head).in("status", ["submitted", "under_review"]),
    supabase.from("certificates").select("id", head).eq("status", "pending_approval"),
    supabase.from("fees").select("id", head).eq("status", "overdue"),
    supabase.from("points_requests").select("id", head).eq("status", "pending"),
    supabase.from("device_requests").select("id", head).eq("status", "pending"),
    supabase.from("courses").select("id, batches(status)").eq("status", "active"),
    settings(supabase).then((data) => ({ data }), () => ({ data: null })),
    supabase.from("academy_networks").select("id", head).eq("is_active", true),
    supabase.from("access_requests").select("id", head).eq("status", "pending"),
    supabase.rpc("low_points_students", { p_limit: 1000 }),
  ]);
  // Student check-in cannot work until the campus GPS point or the academy WiFi is set.
  const cs = (checkin.data ?? null) as { checkin_network_mode?: string | null; campus_latitude?: number | null; campus_longitude?: number | null } | null;
  const mode = cs?.checkin_network_mode ?? "off";
  const noGps = cs ? cs.campus_latitude == null || cs.campus_longitude == null : false;
  const noWifi = !networks.error && (networks.count ?? 0) === 0;
  const checkinBlocked = cs ? (mode === "off" ? noGps : mode === "wifi" ? noWifi : noGps || noWifi) : false;
  // Active courses with no open (planned / active) batch: students cannot be admitted to them yet.
  const noBatch = courseBatches.error ? 0
    : (courseBatches.data ?? []).filter((c) => !(c.batches ?? []).some((b) => b.status === "planned" || b.status === "active")).length;
  [corrections, leave, subs, projects, certs, overdue, points].forEach((r) => check(r, "Approvals"));
  const all: Alert[] = [
    // New phone / laptop sign-in requests: Allow or Reject on the Device requests tab.
    // People who filled the join link: approve, choose the role and set the password.
    { key: "joins", count: joins.error ? 0 : (joins.count ?? 0), label: "join request(s): approve and give a login", href: "/admin/users/requests", tone: "red" },
    { key: "lowpoints", count: lowPoints.error ? 0 : (lowPoints.data?.length ?? 0), label: "student(s) with low points: need attention", href: "/admin?focus=low-points#low-points", tone: "amber" },
    { key: "devices", count: devices.error ? 0 : (devices.count ?? 0), label: "login request(s) from a new device: Allow or Reject", href: "/admin/users/devices", tone: "red" },
    { key: "checkin", count: checkinBlocked ? 1 : 0, label: "setup step left: students cannot mark attendance until the academy WiFi (or campus GPS) is set", href: mode === "off" ? "/admin/settings" : "/admin/settings/wifi", tone: "red" },
    { key: "nobatch", count: noBatch, label: "course(s) without an open batch: create a batch before admitting students", href: "/admin/batches?new=1", tone: "amber" },
    { key: "overdue", count: overdue.count ?? 0, label: "overdue fee account(s)", href: "/admin/fees?status=overdue", tone: "red" },
    { key: "corrections", count: corrections.count ?? 0, label: "attendance correction(s) to approve", href: "/admin/attendance", tone: "amber" },
    { key: "leave", count: leave.count ?? 0, label: "leave request(s) to review", href: "/admin/student-report?view=leave", tone: "amber" },
    { key: "certs", count: certs.count ?? 0, label: "certificate(s) waiting for approval", href: "/admin/certificates", tone: "amber" },
    { key: "points", count: points.count ?? 0, label: "points deduction request(s)", href: "/admin/points", tone: "amber" },
    { key: "subs", count: subs.count ?? 0, label: "assignment submission(s) to review", href: "/academics/assignments", tone: "blue" },
    { key: "projects", count: projects.count ?? 0, label: "project submission(s) to review", href: "/academics/projects", tone: "blue" },
  ];
  return all.filter((a) => a.count > 0);
}

/**
 * Plain-text summary of the dashboard numbers for the AI assistant. Counts and totals only:
 * no names, contact details or other personal data.
 */
export async function metricsSummary(supabase: DB): Promise<string> {
  const settled = await Promise.allSettled([loadKpis(supabase), loadAttendance(supabase), loadFees(supabase), loadAssignmentCompletion(supabase), loadProgress(supabase), loadAlerts(supabase), loadAdmissions(supabase)]);
  const [k, att, fees, asg, prog, alerts, adm] = settled.map((s) => (s.status === "fulfilled" ? s.value : null)) as [
    Kpis | null, Awaited<ReturnType<typeof loadAttendance>> | null, Awaited<ReturnType<typeof loadFees>> | null,
    Awaited<ReturnType<typeof loadAssignmentCompletion>> | null, Awaited<ReturnType<typeof loadProgress>> | null, Alert[] | null,
    Awaited<ReturnType<typeof loadAdmissions>> | null,
  ];
  const lines: string[] = [`Date (academy time): ${todayInAcademy()}`];
  if (k) lines.push(`Students: ${k.totalStudents} total (not archived), ${k.activeStudents} active. Active trainers: ${k.activeTrainers}. Active courses: ${k.activeCourses}. Running (active) batches: ${k.runningBatches}. Pending reviews: ${k.pendingAssignmentReviews} assignment submissions, ${k.pendingProjectReviews} project submissions.`);
  if (adm) lines.push(`Admissions: ${adm.total} in the last 12 months; ${adm.thisMonth} this month, ${adm.lastMonth} last month.`);
  if (att) lines.push(att.total30 ? `Attendance (last 30 days): ${att.rate30}% attended (present + late) out of ${att.total30} marks; ${JSON.stringify(att.last30)}.` : "Attendance (last 30 days): no attendance has been marked.");
  if (fees) lines.push(fees.records ? `Fees: ${fees.records} fee records. Billed ₹${fees.billed}, collected ₹${fees.collected}, waived ₹${fees.waived}, outstanding ₹${fees.outstanding}. By status: ${JSON.stringify(fees.byStatus)}.` : "Fees: no fee records yet.");
  if (asg) lines.push(asg.expected ? `Assignment completion: ${asg.rate}% (${asg.submitted} of ${asg.expected} expected submissions for ${asg.assignments} published assignments past their deadline).` : `Assignment completion: no published assignments past their deadline with enrolled students (${asg.assignments} such assignments).`);
  if (prog) lines.push(`Enrollments by status: ${JSON.stringify(prog.enrollmentCounts)}. Certificates by status: ${JSON.stringify(prog.certCounts)}.`);
  if (alerts) lines.push(alerts.length ? `Waiting for an admin: ${alerts.map((a) => `${a.count} ${a.label}`).join("; ")}.` : "Nothing is waiting for an admin right now.");
  if (settled.some((s) => s.status === "rejected")) lines.push("Some numbers could not be loaded right now.");
  return lines.join("\n");
}
