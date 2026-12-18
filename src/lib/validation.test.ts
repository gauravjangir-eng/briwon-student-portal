import { describe, expect, it } from "vitest";
import { approveJoinSchema, batchSchema, courseSchema, moduleSchema } from "./validation";

const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((r.error?.issues ?? []).map((i) => [String(i.path[0]), i.message]));

describe("course, module and batch forms", () => {
  it("empty course fields get readable messages", () => {
    const e = issues(courseSchema.safeParse({}));
    expect(e).toMatchObject({ code: "Enter a course code", name: "Enter the course name", duration_weeks: "Enter the duration in weeks" });
  });

  it("courses no longer take a fee", () => {
    const r = courseSchema.parse({ code: "c1", name: "TEST course", duration_weeks: "8", fee_amount: "5000" });
    expect(r).not.toHaveProperty("fee_amount");
  });

  it("course codes are upper-cased", () => {
    const r = courseSchema.parse({ code: "test-c1", name: "TEST course", duration_weeks: "8" });
    expect(r.code).toBe("TEST-C1");
  });

  it("empty module fields get readable messages", () => {
    const e = issues(moduleSchema.safeParse({ course_id: "04e62421-934f-4f50-b834-7447f2ac97f6" }));
    expect(e).toMatchObject({ title: "Enter a module title", position: "Enter a position" });
  });

  const batch = {
    course_id: "04e62421-934f-4f50-b834-7447f2ac97f6", code: "test-b1", name: "TEST batch", start_date: "2026-12-01", end_date: "2027-02-28",
    schedule_days: ["1", "3"], class_start_time: "10:00", class_end_time: "12:00", capacity: "20",
  };

  it("accepts a valid batch with an optional trainer", () => {
    expect(batchSchema.safeParse(batch).success).toBe(true);
    expect(batchSchema.safeParse({ ...batch, trainer_id: "70000000-0000-0000-0000-000000000001" }).success).toBe(true);
  });

  it("empty batch fields get readable messages", () => {
    const e = issues(batchSchema.safeParse({}));
    expect(e).toMatchObject({ course_id: "Select a course", code: "Enter a batch code", name: "Enter the batch name", schedule_days: "Pick at least one day" });
  });

  it("rejects an end date before the start date and an end time before the start time", () => {
    expect(issues(batchSchema.safeParse({ ...batch, end_date: "2026-11-01" }))).toEqual({ end_date: "End date must be after start date" });
    expect(issues(batchSchema.safeParse({ ...batch, class_end_time: "09:00" }))).toEqual({ class_end_time: "End time must be after start time" });
  });
});

describe("approveJoinSchema fee", () => {
  const base = { id: "2b1e6a2e-7c1d-4e8a-9a3b-1f2e3d4c5b6a", password: "Abcd-2345-efgh" };
  const batch = "8c6f1f2e-3d4c-4b5a-8f9e-0a1b2c3d4e5f";
  it("asks for the fee when approving a student", () => {
    const r = approveJoinSchema.safeParse({ ...base, role: "student", batch_id: batch, fee_amount: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === "fee_amount")).toBe(true);
  });
  it("accepts a student fee (0 allowed for a free seat) and an optional due date", () => {
    expect(approveJoinSchema.parse({ ...base, role: "student", batch_id: batch, fee_amount: "25000", fee_due: "2027-01-10" }).fee_amount).toBe(25000);
    expect(approveJoinSchema.parse({ ...base, role: "student", batch_id: batch, fee_amount: "0" }).fee_amount).toBe(0);
  });
  it("does not need a fee for mentors", () => {
    expect(approveJoinSchema.safeParse({ ...base, role: "mentor" }).success).toBe(true);
  });
});
