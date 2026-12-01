import { describe, expect, it } from "vitest";
import { staffEmailMessage } from "./invites";

describe("staffEmailMessage (duplicate account guard for new mentors)", () => {
  it("allows an unused email", () => expect(staffEmailMessage({ kind: "none" })).toBe(""));
  it("refuses a student's email and names the Student ID", () =>
    expect(staffEmailMessage({ kind: "student_record", studentId: "x", code: "BRI-2026-0001" })).toContain("BRI-2026-0001"));
  it("refuses an email that already has a student account", () =>
    expect(staffEmailMessage({ kind: "unlinked_student_account", profileId: "x" })).toMatch(/student portal account/));
  it("refuses an admin's email with correct grammar", () =>
    expect(staffEmailMessage({ kind: "staff", label: "an admin account" })).toBe("This email already belongs to an admin account."));
});
