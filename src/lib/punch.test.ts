import { describe, expect, it } from "vitest";
import { punchViewFor, shouldAutoPrompt } from "./punch";
import type { TodaySession } from "@/app/(portal)/student/today-attendance";

const s = (id: string, window: TodaySession["window"], mine: TodaySession["mine"] = null): TodaySession => ({
  id, title: `Class ${id}`, starts_at: "2026-12-04T04:30:00Z", ends_at: "2026-12-04T07:30:00Z", location: null, module: null, window, opensAt: "2026-12-04T04:15:00Z", mine,
});

describe("punchViewFor", () => {
  it("no classes today: no session, nothing to punch", () => {
    expect(punchViewFor([])).toEqual({ kind: "none", next: null });
  });
  it("cancelled classes never get a punch button", () => {
    expect(punchViewFor([s("a", "cancelled")]).kind).toBe("none");
  });
  it("open and not marked: punch in", () => {
    const v = punchViewFor([s("a", "open")]);
    expect(v.kind).toBe("punch");
  });
  it("open and already marked: already marked, no punch button", () => {
    const v = punchViewFor([s("a", "open", { status: "late", check_in_at: "2026-12-04T04:50:00Z" })]);
    expect(v).toMatchObject({ kind: "marked", status: "late", check_in_at: "2026-12-04T04:50:00Z" });
  });
  it("later today: no session right now, shows the next one", () => {
    const v = punchViewFor([s("a", "upcoming")]);
    expect(v).toMatchObject({ kind: "none", next: { id: "a" } });
  });
  it("morning class marked, evening class open: punch the evening one", () => {
    const v = punchViewFor([s("a", "ended", { status: "present", check_in_at: null }), s("b", "open")]);
    expect(v).toMatchObject({ kind: "punch", session: { id: "b" } });
  });
  it("marked earlier today and nothing open: already marked", () => {
    const v = punchViewFor([s("a", "ended", { status: "present", check_in_at: "x" }), s("b", "upcoming")]);
    expect(v).toMatchObject({ kind: "marked", session: { id: "a" } });
  });
  it("class over and not marked: closed", () => {
    expect(punchViewFor([s("a", "ended")]).kind).toBe("closed");
  });
});

describe("shouldAutoPrompt (popup on opening the portal)", () => {
  it("class open and not punched: popup opens", () => {
    expect(shouldAutoPrompt([s("a", "open")], undefined)).toBe(true);
  });
  it("already punched in: no popup", () => {
    expect(shouldAutoPrompt([s("a", "open", { status: "present", check_in_at: null })], undefined)).toBe(false);
  });
  it("no class open right now: no popup", () => {
    expect(shouldAutoPrompt([s("a", "upcoming")], undefined)).toBe(false);
    expect(shouldAutoPrompt([], undefined)).toBe(false);
  });
  it("closed for this class: not again for it, but yes for the next class", () => {
    expect(shouldAutoPrompt([s("a", "open")], "a")).toBe(false);
    expect(shouldAutoPrompt([s("a", "ended"), s("b", "open")], "a")).toBe(true);
  });
});
