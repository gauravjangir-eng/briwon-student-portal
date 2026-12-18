/**
 * Student Report rules: why a student needs attention, what the admin should do next, and the
 * ready-to-send WhatsApp text. Pure functions (no database), so they are unit tested.
 */

export type TodayStatus = "present" | "late" | "absent" | "leave" | "not_marked" | "upcoming" | "no_class";

export type ReportRow = {
  student_id: string;
  full_name: string;
  student_code: string | null;
  phone: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  batch_codes: string | null;
  today_status: TodayStatus;
  today_starts_at: string | null;
  leave_until: string | null;
  leave_reason: string | null;
  next_leave_from: string | null;
  next_leave_to: string | null;
  pending_leave_id: string | null;
  pending_leave_from: string | null;
  pending_leave_to: string | null;
  pending_leave_reason: string | null;
  rate_30: number | null;
  marked_30: number;
  absent_30: number;
  last_present: string | null;
  absent_streak: number;
  leave_days_month: number;
  fee_overdue: number | null;
  points: number;
  missed_assignments: number;
  followup_id: string | null;
  followup_note: string | null;
  followup_on: string | null;
};

export type ReportRules = { today: string; minAttendance: number; lowPoints: number };

export type ReasonKey = "pending_leave" | "followup_due" | "absent_today" | "streak" | "low_attendance" | "fee_overdue" | "missed_assignments" | "low_points" | "not_marked";
export type Reason = { key: ReasonKey; label: string; tone: "red" | "amber" | "blue" | "violet" };

/** Fewer marks than this in 30 days says too little to call attendance "low". */
const MIN_MARKS_FOR_RATE = 4;

export function reasons(r: ReportRow, rules: ReportRules): Reason[] {
  const out: Reason[] = [];
  if (r.pending_leave_id) out.push({ key: "pending_leave", label: "Leave approval pending", tone: "violet" });
  if (r.followup_id && r.followup_on && r.followup_on <= rules.today) out.push({ key: "followup_due", label: r.followup_on < rules.today ? "Follow-up overdue" : "Follow-up due today", tone: "amber" });
  if (r.today_status === "absent") out.push({ key: "absent_today", label: "Absent today", tone: "red" });
  if (r.absent_streak >= 2 && r.today_status !== "leave") out.push({ key: "streak", label: `Missed ${r.absent_streak} classes in a row`, tone: "red" });
  if (r.rate_30 != null && r.marked_30 >= MIN_MARKS_FOR_RATE && r.rate_30 < rules.minAttendance) out.push({ key: "low_attendance", label: `Attendance ${r.rate_30}% (30 days)`, tone: "amber" });
  if (r.fee_overdue && r.fee_overdue > 0) out.push({ key: "fee_overdue", label: "Fee overdue", tone: "red" });
  if (r.missed_assignments > 0) out.push({ key: "missed_assignments", label: `${r.missed_assignments} assignment${r.missed_assignments === 1 ? "" : "s"} not submitted`, tone: "blue" });
  if (r.points < rules.lowPoints) out.push({ key: "low_points", label: `Low points (${r.points})`, tone: "amber" });
  if (r.today_status === "not_marked") out.push({ key: "not_marked", label: "Attendance not marked yet", tone: "blue" });
  return out;
}

/** Reasons that mean someone should message the student (or the parent). */
const MESSAGE_KEYS: ReasonKey[] = ["absent_today", "streak", "low_attendance", "fee_overdue", "missed_assignments", "low_points", "followup_due"];
export const needsMessage = (rs: Reason[]) => rs.some((x) => MESSAGE_KEYS.includes(x.key));

/** One next step, most urgent first. */
export function nextStep(r: ReportRow, rs: Reason[]): string | null {
  const has = (k: ReasonKey) => rs.some((x) => x.key === k);
  if (has("pending_leave")) return "Approve or reject the leave request";
  if (has("followup_due")) return `Follow up: ${r.followup_note ?? "check the note"}`;
  if (has("streak") && r.absent_streak >= 3) return r.guardian_phone ? "Call the student, then the parent" : "Call the student today";
  if (has("absent_today") || has("streak")) return "WhatsApp the student and ask why they missed class";
  if (has("low_attendance")) return "Talk to the student (with the mentor) about attendance";
  if (has("fee_overdue")) return "Send a fee reminder";
  if (has("missed_assignments")) return "Remind them to submit pending assignments";
  if (has("low_points")) return "Guide them on how to earn points";
  if (has("not_marked")) return "Ask the mentor to mark attendance";
  return null;
}

/** Bigger = more urgent. Used to sort the "needs attention" list. */
export function urgency(rs: Reason[], r: ReportRow): number {
  const w: Record<ReasonKey, number> = { pending_leave: 50, followup_due: 40, streak: 30, absent_today: 25, fee_overdue: 15, low_attendance: 12, missed_assignments: 6, low_points: 5, not_marked: 2 };
  return rs.reduce((s, x) => s + w[x.key], 0) + Math.min(r.absent_streak, 10);
}

const first = (name: string) => (name.trim().split(/\s+/)[0] ?? name).trim();
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** WhatsApp text for the student, based on the most important reason. */
export function studentMessage(r: ReportRow, rs: Reason[], academy = "Briwon Academy"): string {
  const has = (k: ReasonKey) => rs.some((x) => x.key === k);
  const hi = `Namaste ${first(r.full_name)},`;
  const sign = `\n\n- ${academy}`;
  if (has("streak")) return `${hi} aap pichhli ${r.absent_streak} class me nahi aaye. Sab theek hai? Koi problem ho to hume batayein, aur agli class me zaroor aaiye.${sign}`;
  if (has("absent_today")) return `${hi} aaj aap class me nahi aaye${r.batch_codes ? ` (${r.batch_codes})` : ""}. Sab theek hai? Kal class me zaroor aaiye.${sign}`;
  if (has("low_attendance")) return `${hi} pichhle 30 din me aapki attendance ${r.rate_30}% hai. Certificate ke liye attendance zaroori hai, kripya regular class aaiye.${sign}`;
  if (has("fee_overdue")) return `${hi} aapki fee ${r.fee_overdue ? rupees(r.fee_overdue) : ""} overdue hai. Kripya jald se jald jama karein. Koi problem ho to office se baat karein.${sign}`;
  if (has("missed_assignments")) return `${hi} aapke ${r.missed_assignments} assignment abhi tak submit nahi hue. Kripya portal par jaldi submit karein.${sign}`;
  if (has("low_points")) return `${hi} aapke points abhi ${r.points} hain. Time par class aur assignments se points badhaiye. Madad chahiye to mentor se baat karein.${sign}`;
  return `${hi} ${academy} se baat karni thi. Jab time ho tab reply karein.${sign}`;
}

/** WhatsApp text for the parent / emergency contact (only for attendance problems). */
export function parentMessage(r: ReportRow, rs: Reason[], academy = "Briwon Academy"): string | null {
  if (!r.guardian_phone) return null;
  const has = (k: ReasonKey) => rs.some((x) => x.key === k);
  const hi = `Namaste${r.guardian_name ? ` ${first(r.guardian_name)}` : ""} ji,`;
  const sign = `\n\n- ${academy}`;
  if (has("streak")) return `${hi} ${r.full_name} pichhli ${r.absent_streak} class me nahi aaye hain. Kripya unse baat karein ya hume call karein.${sign}`;
  if (has("absent_today")) return `${hi} ${r.full_name} aaj class me nahi aaye. Kripya dhyan dein.${sign}`;
  if (has("low_attendance")) return `${hi} ${r.full_name} ki pichhle 30 din ki attendance ${r.rate_30}% hai. Kripya unhe regular class aane ke liye kahein.${sign}`;
  return null;
}

export const TODAY_LABEL: Record<TodayStatus, string> = {
  present: "Present", late: "Late", absent: "Absent", leave: "On leave", not_marked: "Not marked", upcoming: "Class later today", no_class: "No class today",
};

/** Days left of a leave, counting today and the last day. */
export function leaveDaysLeft(today: string, until: string): number {
  const ms = Date.parse(`${until}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86400000) + 1);
}
