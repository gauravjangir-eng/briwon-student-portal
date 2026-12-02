import { describe, expect, it } from "vitest";
import { classifyLogin, generatePassword } from "./login-id";
import { passwordSchema } from "./validation";

describe("classifyLogin", () => {
  it("recognises emails, IDs and usernames", () => {
    expect(classifyLogin(" Rahul@Example.com ")).toEqual({ kind: "email", value: "rahul@example.com" });
    expect(classifyLogin("bri-2026-0001")).toEqual({ kind: "code", value: "BRI-2026-0001" });
    expect(classifyLogin("BRI-M-2026-0002")).toEqual({ kind: "code", value: "BRI-M-2026-0002" });
    expect(classifyLogin("Rahul.Sharma")).toEqual({ kind: "username", value: "rahul.sharma" });
    expect(classifyLogin("rahul.sharma2")).toEqual({ kind: "username", value: "rahul.sharma2" });
  });

  it("rejects things that cannot be a login", () => {
    expect(classifyLogin("")).toBeNull();
    expect(classifyLogin("ab")).toBeNull();
    expect(classifyLogin("rahul sharma")).toBeNull();
    expect(classifyLogin("x'; drop table")).toBeNull();
  });
});

describe("generatePassword", () => {
  it("always meets the portal password rules", () => {
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(10);
      expect(passwordSchema.safeParse({ password: p, confirm: p }).success).toBe(true);
      expect(p).not.toMatch(/[01lIoO]/);
    }
  });

  it("is random", () => {
    expect(new Set(Array.from({ length: 50 }, () => generatePassword())).size).toBe(50);
  });
});
