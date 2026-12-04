import { describe, expect, it } from "vitest";
import { asksDailyReport, datesIn, detectAction, parseAnnouncement, parseLeaveRequest, parseLeaveReview, parsePayment } from "./commands";
import { findPage } from "./navigate";
import { voiceDecision } from "./voice";

const today = "2026-12-04";

describe("new commands are detected", () => {
  it("fee payments", () => {
    expect(detectAction("Rahul Sharma ki 5000 fees jama karo UPI se")).toBe("record_payment");
    expect(detectAction("Record 5000 cash payment for BRI-2026-0001")).toBe("record_payment");
    expect(detectAction("How do I manage fees?")).toBeNull();
    expect(detectAction("fees page kholo")).toBeNull();
  });
  it("leave", () => {
    expect(detectAction("Sab pending leave approve karo")).toBe("review_leave");
    expect(detectAction("Rahul ki chhutti reject karo")).toBe("review_leave");
    expect(detectAction("Kal ki chhutti chahiye kyunki bukhar hai")).toBe("request_leave");
  });
  it("punch in", () => {
    expect(detectAction("punch in")).toBe("punch_in");
    expect(detectAction("mera punch in kar do")).toBe("punch_in");
  });
  it("daily report", () => {
    expect(asksDailyReport("Aaj ki report")).toBe(true);
    expect(asksDailyReport("daily report do")).toBe(true);
    expect(asksDailyReport("kal ki report batao")).toBe(true);
    expect(asksDailyReport("How do I export a report?")).toBe(false);
  });
});

describe("parsePayment", () => {
  it("reads amount, method and student", () => {
    expect(parsePayment("Rahul Sharma ki 5,000 fees jama karo UPI se")).toMatchObject({ amount: 5000, method: "upi", nameQuery: "Rahul Sharma", studentCode: null });
    expect(parsePayment("Record ₹12000 cash for BRI-2026-0007 ref UTR12345")).toMatchObject({ amount: 12000, method: "cash", studentCode: "BRI-2026-0007", reference: "UTR12345" });
    expect(parsePayment("Priya ne kal 3000 bank transfer kiya").yesterday).toBe(true);
  });
});

describe("leave", () => {
  it("review: who and what", () => {
    expect(parseLeaveReview("Sab pending leave approve karo")).toMatchObject({ status: "approved", all: true });
    expect(parseLeaveReview("Rahul Sharma ki leave reject karo")).toMatchObject({ status: "rejected", all: false, nameQuery: "Rahul Sharma" });
  });
  it("request: dates and reason", () => {
    expect(parseLeaveRequest("Kal ki chhutti chahiye kyunki ghar pe function hai", today)).toEqual({ start: "2026-12-05", end: "2026-12-05", reason: "ghar pe function hai" });
    expect(parseLeaveRequest("Leave from 10/12 to 12/12 because I have fever", today)).toEqual({ start: "2026-12-10", end: "2026-12-12", reason: "I have fever" });
    expect(parseLeaveRequest("I need leave for 3 days from 8 dec because of a wedding", today)).toMatchObject({ start: "2026-12-08", end: "2026-12-10" });
    expect(parseLeaveRequest("chhutti chahiye", today).start).toBeNull();
  });
  it("reads dates", () => {
    expect(datesIn("parso", today)).toEqual(["2026-12-06"]);
    expect(datesIn("5 jan", today)).toEqual(["2027-01-05"]);
  });
});

describe("navigation", () => {
  it("opens pages from the person's own menu", () => {
    expect(findPage("fees page kholo", "admin")?.href).toBe("/admin/fees");
    expect(findPage("open batches", "admin")?.href).toBe("/admin/batches");
    expect(findPage("daily report kholo", "admin")?.href).toBe("/admin/reports/daily");
    expect(findPage("fees page kholo", "student")?.href).toBe("/student/fees");
    expect(findPage("mere assignments dikhao", "student")?.href).toBe("/student/assignments");
    expect(findPage("sessions page kholo", "trainer")?.href).toBe("/academics/sessions");
  });
  it("never sends a student to an admin page, and needs an open word", () => {
    expect(findPage("open batches", "student")).toBeNull();
    expect(findPage("what are the fees", "student")).toBeNull();
  });
});

describe("voiceDecision", () => {
  it("understands yes and no", () => {
    expect(voiceDecision("haan")).toBe("confirm");
    expect(voiceDecision("Haan, save kar do")).toBe("confirm");
    expect(voiceDecision("ok")).toBe("confirm");
    expect(voiceDecision("nahi")).toBe("cancel");
    expect(voiceDecision("cancel karo")).toBe("cancel");
    expect(voiceDecision("Give 10 bonus points to Rahul for helping classmates today")).toBeNull();
  });
});

describe("batch announcements without a verb", () => {
  it("'<batch> batch ke liye announcement: …' is an announcement for that batch", () => {
    expect(detectAction("FSWD-2026-A batch ke liye announcement: kal class 11 baje")).toBe("announcement");
    expect(parseAnnouncement("FSWD-2026-A batch ke liye announcement: kal class 11 baje")).toMatchObject({ audience: "batch", batchHint: "FSWD-2026-A" });
    expect(detectAction("What is an announcement?")).toBeNull();
  });
});

import { guessCommand } from "./commands";
describe("guessCommand (cut-off voice commands)", () => {
  it("'aaj ki' means today's report for staff and today's class for students", () => {
    expect(guessCommand("Aaj Ki", "admin")).toEqual({ exact: "Aaj ki report" });
    expect(guessCommand("report", "trainer")).toEqual({ exact: "Aaj ki report" });
    expect(guessCommand("aaj ki", "student")).toEqual({ exact: "Aaj ki class" });
    expect(guessCommand("kal ki", "admin")).toEqual({ exact: "Kal ki report" });
  });
  it("offers choices for other half commands", () => {
    expect(guessCommand("sab pending", "admin")).toEqual({ options: ["Sab pending leave approve karo"] });
    expect(guessCommand("What is SEO and how does it work", "admin")).toBeNull();
    expect(guessCommand("xyz", "admin")).toBeNull();
  });
});
