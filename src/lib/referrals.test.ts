import { describe, expect, it } from "vitest";
import { firstName, normalizeReferralCode, referralLink, whatsappShareUrl } from "./referrals";
import { referralSchema } from "./validation";

describe("referral helpers", () => {
  it("accepts valid codes case-insensitively", () => {
    expect(normalizeReferralCode("abcd2345")).toBe("ABCD2345");
    expect(normalizeReferralCode(" XYZW9876 ")).toBe("XYZW9876");
  });
  it("rejects malformed codes", () => {
    for (const bad of [undefined, null, "", "ABC", "ABCDEFGHI", "ABCD0123", "ABCD-234", "../admin"]) {
      expect(normalizeReferralCode(bad as string)).toBeNull();
    }
  });
  it("builds the link without double slashes", () => {
    expect(referralLink("https://portal.briwon.in/", "ABCD2345")).toBe("https://portal.briwon.in/refer/ABCD2345");
  });
  it("puts the link in the WhatsApp message", () => {
    const url = whatsappShareUrl("https://x.in/refer/ABCD2345", "Riya Sharma");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1]!)).toContain("Riya here!");
    expect(decodeURIComponent(url.split("text=")[1]!)).toContain("https://x.in/refer/ABCD2345");
  });
  it("shows only the first name", () => {
    expect(firstName("  Riya   Sharma ")).toBe("Riya");
    expect(firstName(null)).toBe("");
  });
});

describe("referral form", () => {
  const base = { code: "ABCD2345", full_name: "Rahul Verma", phone: "98765 43210" };
  it("accepts the minimum fields", () => {
    expect(referralSchema.safeParse(base).success).toBe(true);
  });
  it("has no amount or reward field", () => {
    const keys = Object.keys(referralSchema.shape);
    expect(keys.some((k) => /amount|reward|money|payout/i.test(k))).toBe(false);
  });
  it("rejects a filled honeypot and a bad phone", () => {
    expect(referralSchema.safeParse({ ...base, website: "spam" }).success).toBe(false);
    expect(referralSchema.safeParse({ ...base, phone: "abc" }).success).toBe(false);
  });
});
