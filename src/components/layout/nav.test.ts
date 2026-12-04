import { describe, expect, it } from "vitest";
import { EXTRA_PAGES, NAV, findNavItem } from "./nav";

describe("admin menu", () => {
  const items = NAV.admin.flatMap((s) => s.items);

  it("has no Enquiries entry", () => {
    expect(items.some((i) => i.href.startsWith("/admin/leads") || /enquir/i.test(i.label))).toBe(false);
  });

  it("has no Points section (students see their own points; rules are under Settings)", () => {
    expect(NAV.admin.some((s) => s.title === "Points")).toBe(false);
    expect(items.some((i) => i.href.includes("/points"))).toBe(false);
  });

  it("still names the admin points pages for breadcrumbs and Briwon AI", () => {
    expect(EXTRA_PAGES["/admin/points"]).toBe("Points");
    expect(EXTRA_PAGES["/admin/points/rules"]).toBe("Points rules");
    expect(findNavItem("admin", "/admin/points/rules")).toBeUndefined();
  });

  it("keeps My points in the student menu", () => {
    expect(NAV.student.flatMap((s) => s.items).some((i) => i.href === "/student/points")).toBe(true);
  });
});
