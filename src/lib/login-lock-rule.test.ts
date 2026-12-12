import { describe, expect, it } from "vitest";
import { isLocked, LOCK_AFTER_FAILURES } from "./login-lock-rule";

const fail = { event_type: "login_failed" };
const ok = { event_type: "login_success" };

describe("login lock", () => {
  it("stays open below the limit", () => {
    expect(isLocked([])).toBe(false);
    expect(isLocked(Array(LOCK_AFTER_FAILURES - 1).fill(fail))).toBe(false);
  });
  it("locks after the limit of wrong passwords in a row", () => {
    expect(isLocked(Array(LOCK_AFTER_FAILURES).fill(fail))).toBe(true);
  });
  it("a successful sign-in or password change in between resets the count", () => {
    expect(isLocked([fail, fail, ok, fail, fail, fail])).toBe(false);
    expect(isLocked([fail, fail, { event_type: "password_changed" }, fail, fail, fail])).toBe(false);
  });
});
