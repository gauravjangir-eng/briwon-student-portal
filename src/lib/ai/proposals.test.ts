import { describe, expect, it } from "vitest";
import { isProposalKind, parseProposal, proposalNote } from "./proposals";
import { cleanTerm } from "./tools";
import { speechErrorMessage, toSpeakable } from "@/components/assistant/speech";

const id = "6f1c1b7e-1f4e-4c2a-9c1e-2b9f6d1a0b11";

describe("Briwon AI proposals", () => {
  it("accepts a valid points award and rejects bad ones", () => {
    expect(parseProposal("award_points", { student_id: id, points: 10, reason: "Helped classmates" }).ok).toBe(true);
    expect(parseProposal("award_points", { student_id: "rahul", points: 10, reason: "Helped classmates" }).ok).toBe(false);
    expect(parseProposal("award_points", { student_id: id, points: 0, reason: "Helped classmates" }).ok).toBe(false);
    expect(parseProposal("award_points", { student_id: id, points: 500, reason: "Helped classmates" }).ok).toBe(false);
    expect(parseProposal("award_points", { student_id: id, points: 5, reason: "ok" }).ok).toBe(false);
  });

  it("checks attendance statuses and needs at least one entry", () => {
    expect(parseProposal("mark_attendance", { session_id: id, entries: [{ student_id: id, status: "present" }] }).ok).toBe(true);
    expect(parseProposal("mark_attendance", { session_id: id, entries: [{ student_id: id, status: "here" }] }).ok).toBe(false);
    expect(parseProposal("mark_attendance", { session_id: id, entries: [] }).ok).toBe(false);
  });

  it("needs a batch for batch announcements", () => {
    expect(parseProposal("announcement", { title: "Holiday", body: "No class tomorrow", audience: "all" }).ok).toBe(true);
    const r = parseProposal("announcement", { title: "Holiday", body: "No class tomorrow", audience: "batch" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("batch_id");
  });

  it("validates admissions and lower-cases the email", () => {
    const base = { full_name: "Asha Verma", email: "Asha@Example.com", phone: "+91 98765 43210", course_id: id, batch_id: id,
      admission_date: "2026-12-02", emergency_contact_name: "Ravi Verma", emergency_contact_phone: "9876543210" };
    const r = parseProposal("admit_student", base);
    expect(r.ok && r.data.email).toBe("asha@example.com");
    expect(r.ok && r.data.send_invite).toBe(true);
    expect(parseProposal("admit_student", { ...base, email: "not-an-email" }).ok).toBe(false);
    expect(parseProposal("admit_student", { ...base, admission_date: "2/12/2026" }).ok).toBe(false);
  });

  it("knows its kinds and writes history notes", () => {
    expect(isProposalKind("award_points")).toBe(true);
    expect(isProposalKind("delete_student")).toBe(false);
    expect(proposalNote({ title: "Award bonus points" }, "saved", "Awarded 10 point(s).")).toBe("[Action card: Award bonus points — saved: Awarded 10 point(s).]");
  });

  it("keeps PostgREST filter syntax out of search terms", () => {
    expect(cleanTerm("rahul),email.eq.x")).not.toMatch(/[(),]/);
    expect(cleanTerm("  BRI-2026-0001 ")).toBe("BRI-2026-0001");
  });
});

describe("Briwon AI voice helpers", () => {
  it("strips Markdown before reading aloud", () => {
    expect(toSpeakable("Open **Fees** in [Fees](/admin/fees).\n- Step one")).toBe("Open Fees in Fees. Step one.");
  });
  it("explains microphone errors and stays quiet when aborted", () => {
    expect(speechErrorMessage("not-allowed")).toMatch(/Microphone access is blocked/);
    expect(speechErrorMessage("aborted")).toBeNull();
  });
});
