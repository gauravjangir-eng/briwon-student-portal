import { describe, expect, it } from "vitest";
import { courseProgress, pointsStatus } from "./points-status";

describe("pointsStatus", () => {
  it("flags a balance below the low mark and says how many are needed", () => {
    const s = pointsStatus(4, 10, 100);
    expect(s.low).toBe(true);
    expect(s.tone).toBe("amber");
    expect(s.message).toContain("6 more");
  });
  it("is red when the balance is negative", () => {
    expect(pointsStatus(-5, 10, 100)).toMatchObject({ low: true, tone: "red", pct: 0 });
  });
  it("is fine at or above the low mark", () => {
    expect(pointsStatus(10, 10, 100)).toMatchObject({ low: false, pct: 10 });
  });
  it("caps the bar at the goal", () => {
    expect(pointsStatus(150, 10, 100)).toMatchObject({ low: false, pct: 100, tone: "green" });
  });
  it("never divides by zero", () => {
    expect(pointsStatus(5, 0, 0).pct).toBe(100);
  });
});

describe("courseProgress", () => {
  it("is the share of sessions held", () => {
    expect(courseProgress(3, 12)).toBe(25);
    expect(courseProgress(0, 0)).toBe(0);
    expect(courseProgress(20, 10)).toBe(100);
  });
});
