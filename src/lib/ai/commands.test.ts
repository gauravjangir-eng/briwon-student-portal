import { describe, expect, it } from "vitest";
import { attendanceDate, detectAction, draftTrainerQuestion, parseAdmission, parseAnnouncement, parsePointsCommand, planAttendance } from "./commands";

const roster = [
  { id: "r1", name: "Rahul Sharma" },
  { id: "p1", name: "Priya Singh" },
  { id: "a1", name: "Amit Kumar" },
  { id: "n1", name: "Neha Gupta" },
];
const statuses = (text: string) => {
  const p = planAttendance(text, roster);
  return p.ok ? Object.fromEntries(p.entries.map((e) => [e.student_id, e.status])) : p;
};

describe("detectAction", () => {
  it("spots admin commands", () => {
    expect(detectAction("Give 10 bonus points to Rahul for helping")).toBe("award_points");
    expect(detectAction("Rahul ko 10 points do")).toBe("award_points");
    expect(detectAction("Aaj ki class me attendance lagao")).toBe("mark_attendance");
    expect(detectAction("sab present, Amit absent")).toBe("mark_attendance");
    expect(detectAction("Post an announcement for all students: Holiday tomorrow")).toBe("announcement");
    expect(detectAction("Admit Riya Sharma, riya@example.com, 9876543210")).toBe("admit_student");
  });
  it("treats how-to questions as questions", () => {
    expect(detectAction("How do I mark attendance?")).toBeNull();
    expect(detectAction("How do I add a new student?")).toBeNull();
    expect(detectAction("How do points work?")).toBeNull();
    expect(detectAction("What courses are available?")).toBeNull();
  });
});

describe("planAttendance", () => {
  it("handles everyone and exceptions", () => {
    expect(statuses("Sab present, Amit absent")).toEqual({ r1: "present", p1: "present", a1: "absent", n1: "present" });
    expect(statuses("Everyone present except Neha")).toEqual({ r1: "present", p1: "present", a1: "present", n1: "absent" });
    expect(statuses("Amit ko chhodke sab present")).toEqual({ r1: "present", p1: "present", a1: "absent", n1: "present" });
    expect(statuses("Rahul aur Priya late, baaki sab present")).toEqual({ r1: "late", p1: "late", a1: "present", n1: "present" });
  });
  it("includes only named students otherwise", () => {
    expect(statuses("Mark Rahul and Priya present")).toEqual({ r1: "present", p1: "present" });
    expect(statuses("Rahul, Neha absent")).toEqual({ r1: "absent", n1: "absent" });
  });
  it("asks when nothing or an ambiguous name is given", () => {
    expect(planAttendance("attendance lagao", roster)).toEqual({ ok: false, reason: "nothing" });
    const twins = [...roster, { id: "r2", name: "Rahul Verma" }];
    expect(planAttendance("Rahul present", twins)).toMatchObject({ ok: false, reason: "ambiguous" });
    expect(planAttendance("Rahul Sharma present", twins)).toMatchObject({ ok: true, entries: [{ student_id: "r1", status: "present" }] });
  });
  it("reads yesterday", () => {
    expect(attendanceDate("kal ki attendance lagao", "2026-12-02")).toBe("2026-12-01");
    expect(attendanceDate("attendance lagao", "2026-12-02")).toBe("2026-12-02");
  });
});

describe("parsePointsCommand", () => {
  it("reads points, student and reason", () => {
    expect(parsePointsCommand("Give 10 bonus points to Rahul Sharma for helping classmates")).toMatchObject({ points: 10, nameQuery: "Rahul Sharma", reason: "helping classmates" });
    expect(parsePointsCommand("Rahul ko 5 points do")).toMatchObject({ points: 5, nameQuery: "Rahul", reason: null });
    expect(parsePointsCommand("Give 15 points to BRI-2026-0007 for best project")).toMatchObject({ points: 15, studentCode: "BRI-2026-0007", reason: "best project" });
  });
});

describe("parseAnnouncement", () => {
  it("reads audience and message", () => {
    expect(parseAnnouncement("Post an announcement for all students: Tomorrow's class starts at 11 AM.")).toMatchObject({ audience: "students", title: "Tomorrow's class starts at 11 AM" });
    expect(parseAnnouncement("announce for batch DM-01: Holiday on Friday")).toMatchObject({ audience: "batch", batchHint: "DM-01" });
    expect(parseAnnouncement("post an announcement for trainers: Meeting at 5")).toMatchObject({ audience: "trainers" });
    expect(parseAnnouncement("post an announcement")).toBeNull();
  });
});

describe("parseAdmission", () => {
  it("reads all the required details", () => {
    expect(parseAdmission("Admit Riya Sharma, riya@example.com, 9876543210, batch DM-01, emergency contact Mohan Sharma 9876500000")).toMatchObject({
      fullName: "Riya Sharma", email: "riya@example.com", phone: "9876543210", batchHint: "DM-01", emergencyName: "Mohan Sharma", emergencyPhone: "9876500000",
    });
  });
  it("leaves out what was not said", () => {
    expect(parseAdmission("admit Riya Sharma")).toMatchObject({ fullName: "Riya Sharma", email: null, phone: null, emergencyPhone: null });
  });
});

describe("draftTrainerQuestion", () => {
  it("fills in the topic", () => {
    expect(draftTrainerQuestion("draft a question about GA4 events", { name: "Riya", code: "BRI-2026-0001", batch: "DM-01" })).toContain("**GA4 events**");
    expect(draftTrainerQuestion("draft a question", { name: "Riya" })).toBeNull();
  });
});
