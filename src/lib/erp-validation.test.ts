import { describe, expect, it } from "vitest";
import { academyDay, availabilitySchema, eventSchema, holidaySchema, isFutureAcademyTime, monthGrid, shiftMonth, ticketSchema, ticketUpdateSchema } from "./erp-validation";

const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => s.safeParse(v).success;

describe("timetable", () => {
  it("validates a holiday", () => {
    expect(ok(holidaySchema, { holiday_date: "2026-12-25", name: "Christmas" })).toBe(true);
    expect(ok(holidaySchema, { holiday_date: "25/12/2026", name: "Christmas" })).toBe(false);
    expect(ok(holidaySchema, { holiday_date: "2026-12-25", name: "X" })).toBe(false);
  });
  it("rejects availability that ends before it starts", () => {
    const base = { trainer_id: "70000000-0000-0000-0000-000000000001", weekday: "1" };
    expect(ok(availabilitySchema, { ...base, start_time: "10:00", end_time: "18:00" })).toBe(true);
    expect(ok(availabilitySchema, { ...base, start_time: "18:00", end_time: "10:00" })).toBe(false);
    expect(ok(availabilitySchema, { ...base, weekday: "7", start_time: "10:00", end_time: "11:00" })).toBe(false);
  });
  it("builds a Monday-first 6-week grid that covers the month", () => {
    const g = monthGrid("2026-12");
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-11-30"); // 1 Dec 2026 is a Tuesday
    expect(g).toContain("2026-12-31");
    expect(new Date(`${g[0]}T00:00:00Z`).getUTCDay()).toBe(1);
  });
  it("moves between months across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("puts a late-evening UTC time on the next IST day", () => {
    expect(academyDay("2026-12-07T19:00:00Z")).toBe("2026-12-08");
    expect(academyDay("2026-12-07T10:00:00Z")).toBe("2026-12-07");
  });
});

describe("helpdesk", () => {
  it("needs a known category and a real description", () => {
    expect(ok(ticketSchema, { category: "fees", subject: "Receipt missing", description: "I paid on Monday but see no receipt." })).toBe(true);
    expect(ok(ticketSchema, { category: "billing", subject: "Receipt missing", description: "I paid on Monday but see no receipt." })).toBe(false);
    expect(ok(ticketSchema, { category: "fees", subject: "Hi", description: "short" })).toBe(false);
  });
  it("needs a resolution note to resolve", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(ok(ticketUpdateSchema, { ticket_id: id, status: "resolved" })).toBe(false);
    expect(ok(ticketUpdateSchema, { ticket_id: id, status: "resolved", resolution_note: "Receipt re-issued." })).toBe(true);
    expect(ok(ticketUpdateSchema, { ticket_id: id, assigned_to: "none" })).toBe(true);
  });
});

describe("events", () => {
  const base = { title: "SEO workshop", kind: "workshop", date: "2026-12-20", start_time: "11:00", end_time: "13:00" };
  it("accepts a draft event and rejects bad times / links", () => {
    expect(ok(eventSchema, base)).toBe(true);
    expect(ok(eventSchema, { ...base, end_time: "10:00" })).toBe(false);
    expect(ok(eventSchema, { ...base, meeting_url: "http://insecure.example" })).toBe(false);
  });
  it("does not allow a registration deadline after the event", () => {
    expect(ok(eventSchema, { ...base, registration_required: "on", registration_deadline: "2026-12-21" })).toBe(false);
    expect(ok(eventSchema, { ...base, registration_required: "on", registration_deadline: "2026-12-19", capacity: "30" })).toBe(true);
  });
  it("knows whether an academy time is in the future", () => {
    const now = new Date("2026-12-07T06:00:00Z"); // 11:30 IST
    expect(isFutureAcademyTime("2026-12-07", "12:00", now)).toBe(true);
    expect(isFutureAcademyTime("2026-12-07", "11:00", now)).toBe(false);
  });
});

import { examSchema, parseCorrect, parseOptions, questionSchema, secondsLeft } from "./erp-validation";

describe("exams", () => {
  it("reads options one per line and correct answers as 1-based numbers", () => {
    expect(parseOptions(" A \n\nB\r\nC ")).toEqual(["A", "B", "C"]);
    expect(parseCorrect("1, 3", 3)).toEqual([0, 2]);
    expect(parseCorrect("3,1,3", 3)).toEqual([0, 2]);
    expect(parseCorrect("4", 3)).toBeNull();
    expect(parseCorrect("", 3)).toBeNull();
    expect(parseCorrect("x", 3)).toBeNull();
  });
  it("validates MCQ and written questions", () => {
    const base = { course_id: "c0000000-0000-4000-8000-000000000001", prompt: "What is SEO?", marks: "2" };
    expect(questionSchema.safeParse({ ...base, kind: "mcq", options: "A\nB", correct: "2" }).success).toBe(true);
    expect(questionSchema.safeParse({ ...base, kind: "mcq", options: "only one", correct: "1" }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, kind: "mcq", options: "A\nB", correct: "3" }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, kind: "descriptive" }).success).toBe(true);
    expect(questionSchema.safeParse({ ...base, kind: "descriptive", marks: "0" }).success).toBe(false);
  });
  it("needs the exam to close after it opens", () => {
    const e = { title: "Quiz 1", batch_id: "b0000000-0000-4000-8000-000000000001", duration_min: "30", open_date: "2026-12-10", open_time: "10:00", close_date: "2026-12-10", close_time: "12:00" };
    expect(examSchema.safeParse(e).success).toBe(true);
    expect(examSchema.safeParse({ ...e, close_time: "09:00" }).success).toBe(false);
    expect(examSchema.safeParse({ ...e, duration_min: "2" }).success).toBe(false);
  });
  it("counts down on the server clock even when the device clock is wrong", () => {
    const loaded = Date.parse("2026-12-07T10:00:00Z"); // device clock
    // server is 5 minutes ahead of the device; deadline is 10 server-minutes away
    expect(secondsLeft("2026-12-07T10:15:00Z", "2026-12-07T10:05:00Z", loaded, loaded)).toBe(600);
    expect(secondsLeft("2026-12-07T10:15:00Z", "2026-12-07T10:05:00Z", loaded, loaded + 700_000)).toBe(0);
  });
});

describe("E/F validation", () => {
  it("parses tags", async () => {
    const { parseTags } = await import("./erp-validation");
    expect(parseTags(" HTML, css ,html,, ")).toEqual(["html", "css"]);
    expect(parseTags(Array.from({ length: 15 }, (_, i) => `t${i}`).join(","))).toHaveLength(10);
  });
  it("library link items need a link; module needs a course", async () => {
    const { libraryItemSchema } = await import("./erp-validation");
    const id = "11111111-1111-4111-8111-111111111111";
    expect(libraryItemSchema.safeParse({ id, title: "Notes", category: "notes", source: "link" }).success).toBe(false);
    expect(libraryItemSchema.safeParse({ id, title: "Notes", category: "notes", source: "link", url: "https://x.org" }).success).toBe(true);
    expect(libraryItemSchema.safeParse({ id, title: "Notes", category: "notes", source: "file", module_id: id }).success).toBe(false);
  });
  it("finds contact details in public text", async () => {
    const { hasContactDetails, portfolioSchema } = await import("./erp-validation");
    expect(hasContactDetails("mail a.b@gmail.com")).toBe(true);
    expect(hasContactDetails("call +91 98765-43210")).toBe(true);
    expect(hasContactDetails("Built 3 projects in 2024-2025")).toBe(false);
    expect(portfolioSchema.safeParse({ slug: "Aarav-S", display_name: "Aarav" }).data?.slug).toBe("aarav-s");
    expect(portfolioSchema.safeParse({ slug: "-bad", display_name: "Aarav" }).success).toBe(false);
  });
});

describe("G/H validation", () => {
  it("leave dates", async () => {
    const { leaveSchema } = await import("./erp-validation");
    expect(leaveSchema.safeParse({ kind: "sick", start_date: "2026-12-10", end_date: "2026-12-09", reason: "Fever" }).success).toBe(false);
    expect(leaveSchema.safeParse({ kind: "sick", start_date: "2026-01-01", end_date: "2026-04-01", reason: "Long" }).success).toBe(false);
    expect(leaveSchema.safeParse({ kind: "sick", start_date: "2026-12-10", end_date: "2026-12-11", reason: "Fever" }).success).toBe(true);
  });
  it("asset price and warranty are optional, never defaulted", async () => {
    const { assetSchema, assignSchema } = await import("./erp-validation");
    const a = assetSchema.parse({ name: "Laptop", category: "laptop" });
    expect(a.purchase_price).toBeUndefined();
    expect(a.warranty_until).toBeUndefined();
    expect(assetSchema.safeParse({ name: "Laptop", category: "laptop", purchase_date: "2026-05-01", warranty_until: "2026-01-01" }).success).toBe(false);
    expect(assignSchema.safeParse({ asset_id: "11111111-1111-4111-8111-111111111111" }).success).toBe(false);
  });
});
