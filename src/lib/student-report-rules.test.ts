import { describe, expect, it } from "vitest";
import { leaveDaysLeft, needsMessage, nextStep, parentMessage, reasons, studentMessage, urgency, type ReportRow } from "./student-report-rules";
import { asksAbsentToday } from "./ai/commands";

const rules = { today: "2026-12-18", minAttendance: 75, lowPoints: 10 };
const base: ReportRow = {
  student_id: "s1", full_name: "Rahul Sharma", student_code: "BRI-2026-0001", phone: "9876543210", guardian_name: "Suresh Sharma", guardian_phone: "9811111111",
  batch_codes: "FSWD-2026-A", today_status: "present", today_starts_at: null, leave_until: null, leave_reason: null, next_leave_from: null, next_leave_to: null,
  pending_leave_id: null, pending_leave_from: null, pending_leave_to: null, pending_leave_reason: null, rate_30: 90, marked_30: 10, absent_30: 1,
  last_present: "2026-12-18", absent_streak: 0, leave_days_month: 0, fee_overdue: null, points: 40, missed_assignments: 0, followup_id: null, followup_note: null, followup_on: null,
};
const row = (p: Partial<ReportRow>) => ({ ...base, ...p });
const keys = (r: ReportRow) => reasons(r, rules).map((x) => x.key);

describe("student report reasons", () => {
  it("a regular student needs nothing", () => {
    expect(keys(base)).toEqual([]);
    expect(nextStep(base, [])).toBeNull();
  });

  it("flags absent today and a streak, and says to call after 3 in a row", () => {
    const r = row({ today_status: "absent", absent_streak: 3 });
    const rs = reasons(r, rules);
    expect(rs.map((x) => x.key)).toEqual(["absent_today", "streak"]);
    expect(nextStep(r, rs)).toBe("Call the student, then the parent");
    expect(needsMessage(rs)).toBe(true);
  });

  it("a student on approved leave is not flagged for the streak", () => {
    expect(keys(row({ today_status: "leave", absent_streak: 4, leave_until: "2026-12-20" }))).not.toContain("streak");
  });

  it("low attendance only with enough marks", () => {
    expect(keys(row({ rate_30: 50, marked_30: 10 }))).toContain("low_attendance");
    expect(keys(row({ rate_30: 50, marked_30: 2 }))).not.toContain("low_attendance");
    expect(keys(row({ rate_30: 75, marked_30: 10 }))).not.toContain("low_attendance");
  });

  it("pending leave comes first, before anything else", () => {
    const r = row({ pending_leave_id: "l1", today_status: "absent", fee_overdue: 5000 });
    const rs = reasons(r, rules);
    expect(nextStep(r, rs)).toBe("Approve or reject the leave request");
    expect(urgency(rs, r)).toBeGreaterThan(urgency(reasons(row({ fee_overdue: 5000 }), rules), base));
  });

  it("follow-up due today or overdue, not later", () => {
    expect(keys(row({ followup_id: "f", followup_on: "2026-12-18", followup_note: "call again" }))).toContain("followup_due");
    expect(keys(row({ followup_id: "f", followup_on: "2026-12-17" }))).toContain("followup_due");
    expect(keys(row({ followup_id: "f", followup_on: "2026-12-19" }))).not.toContain("followup_due");
    const r = row({ followup_id: "f", followup_on: "2026-12-18", followup_note: "call again" });
    expect(nextStep(r, reasons(r, rules))).toBe("Follow up: call again");
  });

  it("fee, assignments, points and not-marked each give a next step", () => {
    expect(nextStep(row({ fee_overdue: 1200 }), reasons(row({ fee_overdue: 1200 }), rules))).toBe("Send a fee reminder");
    expect(nextStep(row({ missed_assignments: 2 }), reasons(row({ missed_assignments: 2 }), rules))).toBe("Remind them to submit pending assignments");
    expect(nextStep(row({ points: 3 }), reasons(row({ points: 3 }), rules))).toBe("Guide them on how to earn points");
    const nm = row({ today_status: "not_marked" });
    expect(nextStep(nm, reasons(nm, rules))).toBe("Ask the mentor to mark attendance");
    expect(needsMessage(reasons(nm, rules))).toBe(false);
  });
});

describe("WhatsApp messages", () => {
  it("student message names the problem", () => {
    const r = row({ today_status: "absent", absent_streak: 3 });
    expect(studentMessage(r, reasons(r, rules))).toMatch(/^Namaste Rahul, aap pichhli 3 class me nahi aaye/);
    const f = row({ fee_overdue: 12500 });
    expect(studentMessage(f, reasons(f, rules))).toContain("₹12,500");
  });

  it("parent message only for attendance and only with a number", () => {
    const r = row({ today_status: "absent" });
    expect(parentMessage(r, reasons(r, rules))).toMatch(/^Namaste Suresh ji, Rahul Sharma aaj class me nahi aaye/);
    expect(parentMessage(row({ today_status: "absent", guardian_phone: null }), reasons(r, rules))).toBeNull();
    const fee = row({ fee_overdue: 100 });
    expect(parentMessage(fee, reasons(fee, rules))).toBeNull();
  });
});

describe("leave days left", () => {
  it("counts today and the last day", () => {
    expect(leaveDaysLeft("2026-12-18", "2026-12-18")).toBe(1);
    expect(leaveDaysLeft("2026-12-18", "2026-12-20")).toBe(3);
  });
});

describe("Briwon AI: who is absent today", () => {
  it.each(["Aaj kaun absent hai", "aaj kon nahi aaya", "who is absent today", "kaun leave par hai", "absent students list"])("understands %s", (t) => {
    expect(asksAbsentToday(t)).toBe(true);
  });
  it.each(["Aaj sab present, Amit absent", "Rahul ko absent mark karo", "aaj ki report"])("leaves %s to other commands", (t) => {
    expect(asksAbsentToday(t)).toBe(false);
  });
});
