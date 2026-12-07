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
