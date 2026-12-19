import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { name: string; data: Record<string, string> }[] = [];
const record = (name: string) => vi.fn(async (_: unknown, fd: FormData) => {
  calls.push({ name, data: Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])) });
  return { ok: true, message: `${name} ok` };
});

let role = "admin";
vi.mock("@/lib/auth", () => ({ requireRole: vi.fn(async () => ({ id: role, role })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { fee_amount: 25000 } }) }) }) }) })),
}));
vi.mock("./admin", () => ({ admitStudent: record("admitStudent") }));
vi.mock("./academics", () => ({ markAttendance: record("markAttendance"), reviewLeave: record("reviewLeave") }));
vi.mock("./finance", () => ({ recordPayment: record("recordPayment") }));
vi.mock("./student", () => ({ requestLeave: record("requestLeave") }));
vi.mock("./common", () => ({ createAnnouncement: record("createAnnouncement") }));
vi.mock("./points", () => ({ awardBonus: record("awardBonus") }));

const { runAssistantAction } = await import("./assistant");
const { requireRole } = await import("@/lib/auth");
const id = "6f1c1b7e-1f4e-4c2a-9c1e-2b9f6d1a0b11";
const key = "0a7d9a2c-3b1e-4f5a-8c6d-7e8f9a0b1c2d"; // gitleaks:allow (fake test UUID, not a key)

describe("runAssistantAction", () => {
  beforeEach(() => { calls.length = 0; role = "admin"; });

  it("requires a signed-in user and runs the portal's own points action with the card's key", async () => {
    const r = await runAssistantAction("award_points", { student_id: id, points: 10, reason: "Great presentation" }, key);
    expect(requireRole).toHaveBeenCalled();
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual({ name: "awardBonus", data: { student_id: id, points: "10", reason: "Great presentation", key } });
  });

  it("builds attendance form fields per student", async () => {
    await runAssistantAction("mark_attendance", { session_id: id, entries: [{ student_id: key, status: "late" }] }, key);
    expect(calls[0]!.data).toEqual({ session_id: id, [`status:${key}`]: "late" });
  });

  it("uses the course fee when no fee was given", async () => {
    await runAssistantAction("admit_student", { full_name: "Asha Verma", email: "asha@example.com", phone: "9876543210", course_id: id, batch_id: id,
      admission_date: "2026-12-02", emergency_contact_name: "Ravi Verma", emergency_contact_phone: "9876543211" }, key);
    expect(calls[0]!.data).toMatchObject({ fee_amount: "25000", student_id: key, login_mode: "credentials", status: "active" });
  });

  it("rejects unknown kinds, bad keys and invalid input without saving", async () => {
    expect((await runAssistantAction("delete_student", {}, key)).ok).toBe(false);
    expect((await runAssistantAction("award_points", { student_id: id, points: 10, reason: "Great presentation" }, "x")).ok).toBe(false);
    expect((await runAssistantAction("award_points", { student_id: id, points: -5, reason: "Great presentation" }, key)).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("lets each role run only its own kinds", async () => {
    role = "student";
    expect((await runAssistantAction("award_points", { student_id: id, points: 10, reason: "Great presentation" }, key)).ok).toBe(false);
    expect((await runAssistantAction("record_payment", { fee_id: id, amount: 500, paid_on: "2026-12-04", method: "cash" }, key)).ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect((await runAssistantAction("request_leave", { start_date: "2026-12-05", end_date: "2026-12-05", reason: "Family function" }, key)).ok).toBe(true);
    role = "trainer";
    expect((await runAssistantAction("admit_student", {}, key)).ok).toBe(false);
    expect((await runAssistantAction("record_payment", { fee_id: id, amount: 500, paid_on: "2026-12-04", method: "cash" }, key)).ok).toBe(false);
    expect((await runAssistantAction("review_leave", { ids: [id, key], status: "approved" }, key)).ok).toBe(true);
    expect(calls.map((c) => c.name)).toEqual(["requestLeave", "reviewLeave", "reviewLeave"]);
  });

  it("records a payment through the Fees action", async () => {
    await runAssistantAction("record_payment", { fee_id: id, amount: 5000, paid_on: "2026-12-04", method: "upi", notes: "Recorded with Briwon AI" }, key);
    expect(calls[0]).toEqual({ name: "recordPayment", data: { fee_id: id, amount: "5000", paid_on: "2026-12-04", method: "upi", notes: "Recorded with Briwon AI" } });
  });
});
