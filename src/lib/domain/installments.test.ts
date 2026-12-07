import { describe, expect, it } from "vitest";
import { installmentSchedule, planSummary } from "./installments";

const plan = [
  { id: "2", position: 2, label: null, amount: 10000, due_date: "2026-12-10" },
  { id: "1", position: 1, label: "At admission", amount: 5000, due_date: "2026-11-01" },
  { id: "3", position: 3, label: null, amount: 10000, due_date: "2027-01-31" },
];

describe("installmentSchedule", () => {
  it("covers the oldest due dates first", () => {
    const rows = installmentSchedule(plan, 8000, "2026-12-07");
    expect(rows.map((r) => [r.id, r.covered, r.remaining, r.status])).toEqual([
      ["1", 5000, 0, "paid"],
      ["2", 3000, 7000, "partially_paid"],
      ["3", 0, 10000, "upcoming"],
    ]);
  });
  it("marks unpaid past due dates overdue and near ones due soon", () => {
    const rows = installmentSchedule(plan, 0, "2026-12-07");
    expect(rows.map((r) => r.status)).toEqual(["overdue", "due_soon", "upcoming"]);
  });
  it("a partly covered installment past its date is overdue", () => {
    expect(installmentSchedule(plan, 6000, "2026-12-20")[1]!.status).toBe("overdue");
  });
  it("never covers more than each amount, extra money is ignored", () => {
    const rows = installmentSchedule(plan, 99999, "2026-12-07");
    expect(rows.every((r) => r.status === "paid" && r.remaining === 0)).toBe(true);
  });
  it("treats negative paid as zero and keeps paise exact", () => {
    expect(installmentSchedule([{ id: "x", position: 1, label: null, amount: 0.3, due_date: "2027-01-01" }], 0.1 + 0.2, "2026-12-07")[0]!.status).toBe("paid");
    expect(installmentSchedule(plan, -5, "2026-12-07")[0]!.covered).toBe(0);
  });
});

describe("planSummary", () => {
  it("reports planned and unplanned amounts", () => {
    expect(planSummary(plan, 30000)).toEqual({ planned: 25000, unplanned: 5000, overPlanned: false });
    expect(planSummary(plan, 20000).overPlanned).toBe(true);
  });
});
