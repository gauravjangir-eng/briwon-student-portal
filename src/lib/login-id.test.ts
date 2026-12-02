import { describe, expect, it } from "vitest";
import { classifyLogin } from "./login-id";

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
