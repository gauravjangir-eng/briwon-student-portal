import { describe, expect, it } from "vitest";
import { accountStatus, invitationStatus } from "./accounts";

const none = { invited_at: null, email_confirmed_at: null, last_sign_in_at: null };

describe("accountStatus", () => {
  it("is not_invited without a profile", () => expect(accountStatus(null, null)).toBe("not_invited"));
  it("is invited until the person accepts", () => expect(accountStatus({ is_active: true }, { ...none, invited_at: "2026-11-30" })).toBe("invited"));
  it("is active after acceptance", () => expect(accountStatus({ is_active: true }, { ...none, email_confirmed_at: "2026-11-30" })).toBe("active"));
  it("is inactive when access is off, even if accepted", () => expect(accountStatus({ is_active: false }, { ...none, email_confirmed_at: "2026-11-30" })).toBe("inactive"));
});

describe("invitationStatus", () => {
  it("not sent", () => expect(invitationStatus(null, null).label).toBe("Not sent"));
  it("sent (from the record)", () => expect(invitationStatus("2026-11-29", null)).toEqual({ label: "Sent", at: "2026-11-29" }));
  it("accepted wins", () => expect(invitationStatus("2026-11-29", { ...none, email_confirmed_at: "2026-11-30" }).label).toBe("Accepted"));
});
