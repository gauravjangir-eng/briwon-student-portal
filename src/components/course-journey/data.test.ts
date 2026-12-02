import { describe, expect, it } from "vitest";
import { COURSE_LEVELS, formatCoursePrice } from "./data";

describe("course journey levels", () => {
  it("has six levels with unique ids and complete details", () => {
    expect(COURSE_LEVELS).toHaveLength(6);
    expect(new Set(COURSE_LEVELS.map((c) => c.id)).size).toBe(6);
    for (const c of COURSE_LEVELS) {
      expect(c.name && c.category && c.description).toBeTruthy();
      expect(c.highlights.length).toBeGreaterThanOrEqual(3);
      expect(c.price).toBeGreaterThan(0);
    }
  });

  it("formats prices in rupees with Indian grouping", () => {
    expect(formatCoursePrice(60000)).toBe("₹60,000");
    expect(formatCoursePrice(150000)).toBe("₹1,50,000");
  });
});
