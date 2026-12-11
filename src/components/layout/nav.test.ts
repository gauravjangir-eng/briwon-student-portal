import { describe, expect, it } from "vitest";
import { BOTTOM_NAV, EXTRA_PAGES, NAV, findBottomItem, findNavItem } from "./nav";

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

describe("phone bottom bar", () => {
  it("has 4 entries per role, starting with that role's dashboard", () => {
    for (const role of ["admin", "trainer", "student"] as const) {
      expect(BOTTOM_NAV[role]).toHaveLength(4);
      expect(BOTTOM_NAV[role][0]!.href).toBe(NAV[role][0]!.items[0]!.href);
    }
  });

  it("only links to pages that are in that role's menu", () => {
    for (const role of ["admin", "trainer", "student"] as const) {
      const menu = new Set(NAV[role].flatMap((s) => s.items.map((i) => i.href)));
      for (const item of BOTTOM_NAV[role]) expect(menu.has(item.href)).toBe(true);
    }
  });

  it("marks the dashboard only on the dashboard, and sub-pages under their tab", () => {
    expect(findBottomItem("student", "/student")?.label).toBe("Home");
    expect(findBottomItem("student", "/student/fees")).toBeUndefined();
    expect(findBottomItem("student", "/student/attendance")?.label).toBe("Attendance");
    expect(findBottomItem("trainer", "/academics/sessions/abc")?.label).toBe("Attendance");
  });
});
