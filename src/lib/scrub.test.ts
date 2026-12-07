import { describe, expect, it } from "vitest";
import { scrubText } from "./scrub";

describe("scrubText", () => {
  it("removes emails, JWTs, keys, passwords and phone numbers", () => {
    const s = scrubText('user rahul@example.com token=abc123 password: hunter2 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig phone +91 98000 00001 sb_secret_N7UND0');
    expect(s).not.toMatch(/rahul@example.com|abc123|hunter2|eyJhbGci|98000|N7UND0/);
    expect(s).toContain("[email]");
    expect(s).toContain("[token]");
    expect(s).toContain("[number]");
  });
  it("keeps ordinary error text and caps length", () => {
    expect(scrubText("relation \"exams\" does not exist")).toBe("relation \"exams\" does not exist");
    expect(scrubText("x".repeat(5000))).toHaveLength(1000);
  });
});
