import { describe, expect, it } from "vitest";
import { ASSISTANT_PAGES, isSafePortalLink, pageLabel } from "./pages";

describe("assistant links", () => {
  it("allows every listed portal page", () => {
    for (const p of ASSISTANT_PAGES) expect(isSafePortalLink(p.href)).toBe(true);
  });
  it("allows detail pages of known sections", () => {
    expect(isSafePortalLink("/admin/batches/7f3c2a10-1111-4b8e-9c1d-000000000001")).toBe(true);
    expect(isSafePortalLink("/students/abc-123")).toBe(true);
  });
  it("blocks external, protocol-relative and unknown links", () => {
    expect(isSafePortalLink("https://evil.example/admin")).toBe(false);
    expect(isSafePortalLink("//evil.example")).toBe(false);
    expect(isSafePortalLink("javascript:alert(1)")).toBe(false);
    expect(isSafePortalLink("/api/export/students")).toBe(false);
    expect(isSafePortalLink("/admin/batches/../../api/files")).toBe(false);
  });
});

describe("pageLabel", () => {
  it("names the current page", () => {
    expect(pageLabel("/admin/fees")).toBe("Fees");
    expect(pageLabel("/admin/fees/123")).toBe("a detail page under Fees");
    expect(pageLabel("/admin")).toBe("Dashboard");
    expect(pageLabel("/somewhere")).toBe("an admin page");
  });
});
