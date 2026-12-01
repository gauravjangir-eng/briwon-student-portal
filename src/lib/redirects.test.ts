import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirects";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/set-password", "/")).toBe("/set-password");
    expect(safeNextPath("/student/fees?tab=paid", "/")).toBe("/student/fees?tab=paid");
  });

  it("falls back when there is no path", () => {
    expect(safeNextPath(undefined, "/x")).toBe("/x");
    expect(safeNextPath(null, "/x")).toBe("/x");
    expect(safeNextPath("", "/x")).toBe("/x");
  });

  it("rejects addresses that leave the site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "evil.example", "javascript:alert(1)"]) {
      expect(safeNextPath(bad, "/x")).toBe("/x");
    }
  });
});
