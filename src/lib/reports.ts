import type { Role } from "@/lib/auth";

/**
 * Report registry (pure, unit tested). Each report says WHO may export it and which
 * columns each role receives. Database RLS limits the ROWS (a mentor only gets their
 * batches, a student only their own records); this registry limits the COLUMNS, so
 * personal data (contact details, fees) never leaves in an export a role should not get.
 */
export type ReportFormat = "csv" | "xlsx" | "pdf";
export const FORMATS: ReportFormat[] = ["csv", "xlsx", "pdf"];
export const PDF_ROW_LIMIT = 1500;

export type ReportDef = {
  key: string;
  title: string;
  text: string;
  /** Who may export, and the column whitelist for that role ("*" = every column). */
  access: Partial<Record<Role, "*" | string[]>>;
  /** Title for students, who only ever get their own records. */
  studentTitle?: string;
  filters?: ("batch" | "dates")[];
};

export const REPORTS: ReportDef[] = [
  { key: "students", title: "Students", text: "Students with ID, course, batch and status. Contact details only for admins.", filters: ["batch"],
    access: { admin: "*", trainer: ["student_id", "name", "status", "admission_date", "course", "batch"] } },
  { key: "attendance", title: "Attendance register", studentTitle: "My attendance", text: "Every attendance mark with session date and source.", filters: ["batch", "dates"],
    access: { admin: "*", trainer: "*", student: ["session_start", "batch", "session", "status", "source", "check_in_at"] } },
  { key: "attendance-summary", title: "Attendance summary", text: "Attendance % per student per batch, with late weighting.", filters: ["batch"],
    access: { admin: "*", trainer: "*" } },
  { key: "submissions", title: "Assignment submissions", studentTitle: "My assignments", text: "Submissions, timestamps, late flags, marks and review status.", filters: ["batch", "dates"],
    access: { admin: "*", trainer: "*", student: ["batch", "assignment", "deadline", "first_submitted_at", "last_submitted_at", "late", "attempt", "marks", "max_marks", "status"] } },
  { key: "exam-results", title: "Online exam results", text: "Submitted attempts with score, pass/fail and marking status.", filters: ["batch", "dates"],
    access: { admin: "*", trainer: "*" } },
  { key: "fees", title: "Fees & balances", text: "Fee totals, paid, waived, balance and status per enrollment.", filters: ["batch"], access: { admin: "*" } },
  { key: "payments", title: "Payment history", text: "Every payment with receipt number, method and reference.", filters: ["dates"], access: { admin: "*" } },
  { key: "certificates", title: "Certificates", text: "Issued and revoked certificates with grade and number.", access: { admin: "*" } },
  { key: "placements", title: "Placements", text: "Applications, companies, roles and outcomes.", access: { admin: "*" } },
  { key: "points", title: "Points ledger", studentTitle: "My points", text: "Every points award, deduction and correction with reason and rule version.", filters: ["dates"],
    access: { admin: "*", trainer: ["date", "student_id", "name", "points", "type", "rule", "related_to", "reason", "reversed"], student: ["date", "points", "type", "rule", "related_to", "reason", "reversed"] } },
  { key: "support-tickets", title: "Support tickets", text: "Tickets with category, priority, status, assignment and response times (no message text).", filters: ["dates"], access: { admin: "*" } },
  { key: "library-usage", title: "Library usage", text: "Library items with status, version and number of opens.", access: { admin: "*" } },
  { key: "assets", title: "Asset register", text: "Assets with tag, status, holder and condition. Purchase details appear only where entered.", access: { admin: "*" } },
  { key: "student-report", title: "Student report", text: "Every active student: today's attendance, leave, 30-day attendance, classes missed in a row, overdue fee, points, pending assignments and the next step.", access: { admin: "*" } },
  { key: "staff-leave", title: "Mentor leave", text: "Leave requests and decisions.", filters: ["dates"], access: { admin: "*" } },
];

export const reportByKey = (key: string) => REPORTS.find((r) => r.key === key);
export const canExport = (def: ReportDef | undefined, role: Role) => Boolean(def?.access[role]);
export const reportsFor = (role: Role) => REPORTS.filter((r) => r.access[role]);

/** Keeps only the columns the role may receive, in the registry's order. */
export function scopeColumns(def: ReportDef, role: Role, rows: Record<string, unknown>[]) {
  const allowed = def.access[role];
  if (!allowed) return [];
  if (allowed === "*") return rows;
  return rows.map((r) => Object.fromEntries(allowed.map((c) => [c, r[c]])));
}

export const parseFormat = (v: string | null): ReportFormat => (FORMATS.includes(v as ReportFormat) ? (v as ReportFormat) : "csv");

/** Cell text for every format: arrays joined, dates/numbers as given, null as empty. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.join("; ");
  return String(v);
}
