import { describe, expect, it } from "vitest";
import { generatePassword } from "./generated-password";
import { passwordSchema } from "./validation";

describe("generatePassword", () => {
  it("passes the portal password rule and is different every time", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
      expect(passwordSchema.safeParse({ password: p, confirm: p }).success).toBe(true);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});
