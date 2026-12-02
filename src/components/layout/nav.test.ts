import { describe, expect, it } from "vitest";
import { NAV, findNavItem } from "./nav";

describe("admin menu", () => {
  const items = NAV.admin.flatMap((s) => s.items);

  it("has no Enquiries entry", () => {
    expect(items.some((i) => i.href.startsWith("/admin/leads") || /enquir/i.test(i.label))).toBe(false);
  });

  it("shows Points as its own highlighted section right after the dashboard", () => {
    const points = NAV.admin[1]!;
    expect(points.title).toBe("Points");
    expect(points.highlight).toBe(true);
    expect(points.items.map((i) => i.href)).toEqual(["/admin/points", "/academics/points", "/admin/points/rules"]);
    expect(items.filter((i) => i.href === "/admin/points")).toHaveLength(1);
  });

  it("marks the most specific points page as active", () => {
    expect(findNavItem("admin", "/admin/points/rules")?.label).toBe("Points Rules");
    expect(findNavItem("admin", "/admin/points")?.label).toBe("Points Overview");
  });
});
