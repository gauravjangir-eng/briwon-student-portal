import { describe, expect, it } from "vitest";
import { REPORTS, canExport, parseFormat, reportByKey, reportsFor, scopeColumns } from "./reports";

describe("report permissions", () => {
  it("students never get admin-only reports", () => {
    const keys = reportsFor("student").map((r) => r.key);
    expect(keys).toEqual(["attendance", "submissions", "points"]);
    for (const k of ["students", "fees", "payments", "certificates", "placements", "support-tickets", "assets", "staff-leave"]) expect(canExport(reportByKey(k), "student")).toBe(false);
  });
  it("mentors never get fees, payments or contact details", () => {
    expect(canExport(reportByKey("fees"), "trainer")).toBe(false);
    expect(canExport(reportByKey("payments"), "trainer")).toBe(false);
    const rows = scopeColumns(reportByKey("students")!, "trainer", [{ student_id: "S1", name: "A", email: "a@x.com", phone: "999", status: "active", course: "FSWD", batch: "B1", admission_date: "2026-01-01" }]);
    expect(Object.keys(rows[0]!)).not.toContain("email");
    expect(Object.keys(rows[0]!)).not.toContain("phone");
  });
  it("admins keep every column; unknown roles get nothing", () => {
    const row = { a: 1, b: 2 };
    expect(scopeColumns(reportByKey("fees")!, "admin", [row])).toEqual([row]);
    expect(scopeColumns(reportByKey("fees")!, "trainer", [row])).toEqual([]);
  });
  it("every report has a unique key and at least admin access", () => {
    expect(new Set(REPORTS.map((r) => r.key)).size).toBe(REPORTS.length);
    expect(REPORTS.every((r) => r.access.admin === "*")).toBe(true);
  });
  it("parses formats safely", () => {
    expect(parseFormat("xlsx")).toBe("xlsx");
    expect(parseFormat("exe")).toBe("csv");
    expect(parseFormat(null)).toBe("csv");
  });
});
