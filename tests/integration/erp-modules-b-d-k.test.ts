/**
 * B. Timetable, D. Helpdesk, K. Notices & events: RLS and business rules.
 * LOCAL disposable Supabase only (same guard as database.test.ts).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const FSWD = "b0000000-0000-0000-0000-000000000001";
const UIUX = "b0000000-0000-0000-0000-000000000002";
const DA = "b0000000-0000-0000-0000-000000000003";
const T1 = "70000000-0000-0000-0000-000000000001";
const T2 = "70000000-0000-0000-0000-000000000002";
const DAY = "2031-03-11"; // far from seed data
const at = (hhmm: string, day = DAY) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}
const uid = async (c: SupabaseClient) => (await c.auth.getUser()).data.user!.id;

describe.skipIf(!run)("B · D · K modules", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, student4: SupabaseClient, service: SupabaseClient;
  const sessions: string[] = [];

  beforeAll(async () => {
    [admin, trainer, trainer2, student, student2, student4] = await Promise.all([
      signIn("admin@example.com"), signIn("trainer@example.com"), signIn("trainer2@example.com"),
      signIn("student@example.com"), signIn("student2@example.com"), signIn("student4@example.com"),
    ]);
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("class_sessions").delete().gte("starts_at", "2031-01-01").lt("starts_at", "2032-01-01");
    await service.from("holidays").delete().gte("holiday_date", "2031-01-01");
    // leftovers of an earlier run, so the test can be repeated on the same database
    await service.from("academy_events").delete().like("title", "TEST %");
    await service.from("announcements").delete().like("title", "TEST %");
    await service.from("notifications").delete().like("title", "%TEST %");
  });

  afterAll(async () => {
    if (!run) return;
    await service.from("class_sessions").delete().gte("starts_at", "2031-01-01").lt("starts_at", "2032-01-01");
    await service.from("holidays").delete().gte("holiday_date", "2031-01-01");
    await service.from("trainer_availability").delete().eq("note", "TEST");
    await service.from("academy_events").delete().like("title", "TEST %");
    await service.from("announcements").delete().like("title", "TEST %");
  });

  // ---------------- B. Timetable ----------------
  it("only admins add holidays, and no class can be booked on one", async () => {
    const s = await student.from("holidays").insert({ holiday_date: "2031-03-12", name: "TEST student holiday" });
    expect(s.error).not.toBeNull();
    const t = await trainer.from("holidays").insert({ holiday_date: "2031-03-12", name: "TEST trainer holiday" });
    expect(t.error).not.toBeNull();
    const a = await admin.from("holidays").insert({ holiday_date: "2031-03-12", name: "TEST Holi", batch_id: FSWD }).select("id").single();
    expect(a.error).toBeNull();
    const blocked = await trainer.from("class_sessions").insert({ batch_id: FSWD, trainer_id: T1, title: "TEST on holiday", starts_at: at("10:00", "2031-03-12"), ends_at: at("12:00", "2031-03-12") });
    expect(blocked.error?.message).toMatch(/holiday/i);
    // the holiday is for FSWD only: another batch can still have class that day
    const other = await trainer2.from("class_sessions").insert({ batch_id: UIUX, trainer_id: T2, title: "TEST other batch", starts_at: at("10:00", "2031-03-12"), ends_at: at("12:00", "2031-03-12") }).select("id").single();
    expect(other.error).toBeNull();
    sessions.push(other.data!.id);
    // students of other batches do not see a batch holiday; the FSWD student does
    expect((await student4.from("holidays").select("id").eq("id", a.data!.id)).data).toHaveLength(0);
    expect((await student.from("holidays").select("id").eq("id", a.data!.id)).data).toHaveLength(1);
  });

  it("blocks a mentor from being double-booked", async () => {
    const first = await trainer.from("class_sessions").insert({ batch_id: FSWD, trainer_id: T1, title: "TEST first", starts_at: at("10:00"), ends_at: at("12:00"), location: "Lab 9" }).select("id").single();
    expect(first.error).toBeNull();
    sessions.push(first.data!.id);
    const clash = await trainer.from("class_sessions").insert({ batch_id: DA, trainer_id: T1, title: "TEST clash", starts_at: at("11:00"), ends_at: at("13:00") });
    expect(clash.error?.message).toMatch(/mentor already has a class/i);
    const after = await trainer.from("class_sessions").insert({ batch_id: DA, trainer_id: T1, title: "TEST back to back", starts_at: at("12:00"), ends_at: at("13:00") }).select("id").single();
    expect(after.error).toBeNull();
    sessions.push(after.data!.id);
  });

  it("blocks a room double-booking but not online classes", async () => {
    const room = await trainer2.from("class_sessions").insert({ batch_id: UIUX, trainer_id: T2, title: "TEST room clash", starts_at: at("11:00"), ends_at: at("12:30"), location: "  lab 9 " });
    expect(room.error?.message).toMatch(/room is already booked/i);
    const online = await trainer2.from("class_sessions").insert({ batch_id: UIUX, trainer_id: T2, title: "TEST online", starts_at: at("11:00"), ends_at: at("12:30"), location: "Online (Zoom)" }).select("id").single();
    expect(online.error).toBeNull();
    sessions.push(online.data!.id);
  });

  it("records reschedules and cancellations with reasons, visible to the batch only", async () => {
    const id = sessions[1]!; // FSWD "TEST first"
    const r = await trainer.from("class_sessions").update({ starts_at: at("14:00"), ends_at: at("16:00"), reschedule_reason: "Mentor at a workshop" }).eq("id", id);
    expect(r.error).toBeNull();
    const c = await trainer.from("class_sessions").update({ status: "cancelled", cancel_reason: "Power cut" }).eq("id", id);
    expect(c.error).toBeNull();
    const { data } = await student.from("session_changes").select("change, reason").eq("session_id", id).order("id");
    expect(data?.map((d) => d.change)).toEqual(["rescheduled", "cancelled"]);
    expect(data?.[0]?.reason).toBe("Mentor at a workshop");
    expect((await student4.from("session_changes").select("id").eq("session_id", id)).data).toHaveLength(0);
    const { data: notes } = await service.from("notifications").select("title").eq("type", "timetable_change").like("title", "%TEST first%");
    expect(notes?.length).toBeGreaterThan(0);
  });

  it("restoring a cancelled class re-checks clashes", async () => {
    // A new class takes the freed slot, so restoring the cancelled one must fail.
    const take = await trainer.from("class_sessions").insert({ batch_id: DA, trainer_id: T1, title: "TEST takes slot", starts_at: at("14:00"), ends_at: at("15:00") }).select("id").single();
    expect(take.error).toBeNull();
    sessions.push(take.data!.id);
    const restore = await trainer.from("class_sessions").update({ status: "scheduled" }).eq("id", sessions[1]!);
    expect(restore.error?.message).toMatch(/mentor already has a class/i);
  });

  it("admin cancels the classes on a holiday in one step", async () => {
    const s = await trainer.from("class_sessions").insert({ batch_id: FSWD, trainer_id: T1, title: "TEST before holiday", starts_at: at("10:00", "2031-03-20"), ends_at: at("11:00", "2031-03-20") }).select("id").single();
    expect(s.error).toBeNull();
    sessions.push(s.data!.id);
    const h = await admin.from("holidays").insert({ holiday_date: "2031-03-20", name: "TEST Strike" }).select("id").single();
    expect((await trainer.rpc("cancel_sessions_for_holiday", { p_holiday: h.data!.id })).error).not.toBeNull();
    const { data: n, error } = await admin.rpc("cancel_sessions_for_holiday", { p_holiday: h.data!.id });
    expect(error).toBeNull();
    expect(n).toBeGreaterThanOrEqual(1);
    const { data: row } = await service.from("class_sessions").select("status, cancel_reason").eq("id", s.data!.id).single();
    expect(row).toMatchObject({ status: "cancelled", cancel_reason: "Holiday: TEST Strike" });
  });

  it("mentors manage only their own availability; students cannot see it", async () => {
    expect((await trainer.from("trainer_availability").insert({ trainer_id: T1, weekday: 2, start_time: "09:00", end_time: "13:00", note: "TEST" })).error).toBeNull();
    expect((await trainer.from("trainer_availability").insert({ trainer_id: T2, weekday: 2, start_time: "09:00", end_time: "13:00", note: "TEST" })).error).not.toBeNull();
    expect((await student.from("trainer_availability").select("id").eq("note", "TEST")).data).toHaveLength(0);
    // 11 Mar 2031 is a Tuesday (weekday 2): 10–12 is inside, 14–16 is outside
    expect((await trainer.rpc("trainer_available", { p_trainer: T1, p_start: at("10:00"), p_end: at("12:00") })).data).toBe(true);
    expect((await trainer.rpc("trainer_available", { p_trainer: T1, p_start: at("14:00"), p_end: at("16:00") })).data).toBe(false);
    expect((await trainer.rpc("trainer_available", { p_trainer: T2, p_start: at("14:00"), p_end: at("16:00") })).data).toBeNull();
  });

  it("sends one reminder per class, about an hour before", async () => {
    const soon = new Date(Date.now() + 30 * 60_000);
    const s = await service.from("class_sessions").insert({ batch_id: FSWD, trainer_id: null, title: "TEST reminder class", starts_at: soon.toISOString(), ends_at: new Date(soon.getTime() + 3600_000).toISOString() }).select("id").single();
    expect(s.error).toBeNull();
    const first = await service.rpc("session_reminders_internal", { p_minutes: 60 });
    expect(first.error).toBeNull();
    const second = await service.rpc("session_reminders_internal", { p_minutes: 60 });
    expect(second.data).toBe(0);
    const { data: mine } = await student2.from("notifications").select("id").eq("type", "session_reminder").like("title", "%TEST reminder class%");
    expect(mine).toHaveLength(1);
    expect((await student.rpc("session_reminders_internal" as never)).error).not.toBeNull();
    await service.from("class_sessions").delete().eq("id", s.data!.id);
  });

  // ---------------- D. Helpdesk ----------------
  let academicTicket: string, feesTicket: string;
  it("a student raises tickets; defaults cannot be forced", async () => {
    const me = await uid(student);
    const a = await student.from("support_tickets").insert({ requester_id: me, category: "academic", subject: "TEST cannot open lesson", description: "The lesson page shows an error.", status: "resolved", assigned_to: me, priority: "urgent" }).select("*").single();
    expect(a.error).toBeNull();
    expect(a.data).toMatchObject({ status: "open", assigned_to: null, priority: "high", requester_name: "Aarav Sharma" });
    expect(a.data!.ticket_no).toMatch(/^TKT-\d{4}-\d{4}$/);
    academicTicket = a.data!.id;
    const f = await student.from("support_tickets").insert({ requester_id: me, category: "fees", subject: "TEST receipt missing", description: "Paid cash, no receipt yet." }).select("id").single();
    feesTicket = f.data!.id;
    // cannot raise a ticket in someone else's name
    expect((await student.from("support_tickets").insert({ requester_id: await uid(student2), category: "other", subject: "TEST fake", description: "Pretending to be someone." })).error).not.toBeNull();
    const { data: n } = await admin.from("notifications").select("id").eq("type", "support_ticket").like("body", "%TEST cannot open lesson%");
    expect(n?.length).toBeGreaterThan(0);
  });

  it("students see only their own tickets; mentors only authorized ones", async () => {
    expect((await student2.from("support_tickets").select("id").in("id", [academicTicket, feesTicket])).data).toHaveLength(0);
    const t1 = (await trainer.from("support_tickets").select("id").in("id", [academicTicket, feesTicket])).data?.map((r) => r.id);
    expect(t1).toEqual([academicTicket]); // teaches the student; fees stays with admins
    expect((await trainer2.from("support_tickets").select("id").in("id", [academicTicket, feesTicket])).data).toHaveLength(0);
    expect((await admin.from("support_tickets").select("id").in("id", [academicTicket, feesTicket])).data).toHaveLength(2);
    expect((await trainer2.from("support_ticket_messages").insert({ ticket_id: academicTicket, author_id: await uid(trainer2), body: "hi" })).error).not.toBeNull();
  });

  it("staff-only notes stay hidden from the student", async () => {
    expect((await admin.from("support_ticket_messages").insert({ ticket_id: feesTicket, author_id: await uid(admin), body: "TEST internal: check cash book", is_internal: true })).error).toBeNull();
    expect((await admin.from("support_ticket_messages").insert({ ticket_id: feesTicket, author_id: await uid(admin), body: "TEST we are checking", is_internal: false })).error).toBeNull();
    const { data } = await student.from("support_ticket_messages").select("body").eq("ticket_id", feesTicket);
    expect(data?.map((m) => m.body)).toEqual(["TEST we are checking"]);
    expect((await student.from("support_ticket_messages").insert({ ticket_id: feesTicket, author_id: await uid(student), body: "sneaky", is_internal: true })).error).not.toBeNull();
  });

  it("status changes go through the rules", async () => {
    // students cannot edit tickets directly, nor set staff statuses
    const direct = await student.from("support_tickets").update({ status: "resolved" }).eq("id", feesTicket).select("id");
    expect(direct.data ?? []).toHaveLength(0);
    expect((await student.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "in_progress" })).error).not.toBeNull();
    // mentor cannot touch a fees ticket they are not assigned to
    expect((await trainer.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "in_progress" })).error).not.toBeNull();
    // admin assigns the mentor; now the mentor can see and handle it
    const assign = await admin.rpc("update_support_ticket", { p_ticket: feesTicket, p_assigned_to: "a0000000-0000-0000-0000-000000000011" });
    expect(assign.error).toBeNull();
    expect((await trainer.from("support_tickets").select("id").eq("id", feesTicket)).data).toHaveLength(1);
    expect((await trainer.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "resolved" })).error?.message).toMatch(/resolution note/i);
    const wait = await trainer.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "waiting_on_requester" });
    expect(wait.error).toBeNull();
    // student reply puts it back to open
    expect((await student.from("support_ticket_messages").insert({ ticket_id: feesTicket, author_id: await uid(student), body: "TEST here is the slip number 42" })).error).toBeNull();
    expect((await admin.from("support_tickets").select("status").eq("id", feesTicket).single()).data?.status).toBe("open");
    const res = await trainer.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "resolved", p_resolution_note: "Receipt issued." });
    expect(res.error).toBeNull();
    const { data: n } = await student.from("notifications").select("title").eq("type", "support_ticket").like("title", "%is now resolved%");
    expect(n?.length).toBeGreaterThan(0);
    // the student closes it; then cannot reply until reopened
    expect((await student.rpc("update_support_ticket", { p_ticket: feesTicket, p_status: "closed" })).error).toBeNull();
    expect((await student.from("support_ticket_messages").insert({ ticket_id: feesTicket, author_id: await uid(student), body: "more" })).error).not.toBeNull();
    const { data: ev } = await student.from("support_ticket_events").select("event").eq("ticket_id", feesTicket);
    expect(ev?.map((e) => e.event)).toEqual(expect.arrayContaining(["created", "assigned", "status", "reply"]));
    expect(ev?.map((e) => e.event)).not.toContain("internal_note"); // the student never learns a staff note exists
    expect((await admin.from("support_ticket_events").select("event").eq("ticket_id", feesTicket).eq("event", "internal_note")).data).toHaveLength(1);
  });

  // ---------------- K. Notices & events ----------------
  it("scheduled notices stay hidden and silent until the publish time", async () => {
    const me = await uid(admin);
    const future = new Date(Date.now() + 2 * 86400_000).toISOString();
    const a = await admin.from("announcements").insert({ title: "TEST scheduled notice", body: "Later", audience: "students", category: "exam", published_at: future, created_by: me }).select("id").single();
    expect(a.error).toBeNull();
    expect((await student.from("announcements").select("id").eq("id", a.data!.id)).data).toHaveLength(0);
    expect((await student.from("notifications").select("id").eq("title", "TEST scheduled notice")).data).toHaveLength(0);
    await service.from("announcements").update({ published_at: new Date(Date.now() - 1000).toISOString() }).eq("id", a.data!.id);
    expect((await service.rpc("publish_scheduled_announcements_internal")).error).toBeNull();
    expect((await student.from("notifications").select("id").eq("title", "TEST scheduled notice")).data).toHaveLength(1);
    expect((await service.rpc("publish_scheduled_announcements_internal")).data).toBe(0); // no duplicates
    // read tracking
    expect((await student.rpc("mark_announcements_read", { p_ids: [a.data!.id] })).data).toBe(1);
    expect((await student.rpc("mark_announcements_read", { p_ids: [a.data!.id] })).data).toBe(0);
    expect((await student.from("announcement_reads").insert({ announcement_id: a.data!.id, profile_id: await uid(student2) })).error).not.toBeNull();
    expect((await admin.from("announcement_reads").select("profile_id").eq("announcement_id", a.data!.id)).data).toHaveLength(1);
  });

  it("draft events are hidden; registration respects capacity and audience", async () => {
    const me = await uid(admin);
    const start = new Date(Date.now() + 5 * 86400_000);
    const e = await admin.from("academy_events").insert({ title: "TEST SEO workshop", kind: "workshop", starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 7200_000).toISOString(), registration_required: true, capacity: 1, created_by: me }).select("id, status").single();
    expect(e.error).toBeNull();
    expect(e.data!.status).toBe("draft");
    expect((await student.from("academy_events").select("id").eq("id", e.data!.id)).data).toHaveLength(0);
    expect((await student.rpc("register_for_event", { p_event: e.data!.id })).error).not.toBeNull();
    expect((await trainer.from("academy_events").update({ status: "published" }).eq("id", e.data!.id).select("id")).data ?? []).toHaveLength(0);
    expect((await admin.from("academy_events").update({ status: "published" }).eq("id", e.data!.id)).error).toBeNull();
    expect((await student.from("notifications").select("id").eq("title", "Workshop: TEST SEO workshop")).data).toHaveLength(1);
    expect((await student.rpc("register_for_event", { p_event: e.data!.id })).data).toBe("registered");
    expect((await student.rpc("register_for_event", { p_event: e.data!.id })).data).toBe("already_registered");
    expect((await student2.rpc("register_for_event", { p_event: e.data!.id })).error?.message).toMatch(/full/i);
    expect((await student2.from("event_registrations").select("profile_id").eq("event_id", e.data!.id)).data).toHaveLength(0);
    expect((await student2.rpc("event_seat_counts", { p_events: [e.data!.id] })).data?.[0]?.registered).toBe(1);
    expect((await student.rpc("register_for_event", { p_event: e.data!.id, p_cancel: true })).data).toBe("cancelled");
    expect((await student2.rpc("register_for_event", { p_event: e.data!.id })).data).toBe("registered");
    // batch-only event: other batches cannot see or register
    const b = await admin.from("academy_events").insert({ title: "TEST UIUX demo day", kind: "event", batch_id: UIUX, status: "published", starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600_000).toISOString(), registration_required: true, created_by: me }).select("id").single();
    expect((await student.from("academy_events").select("id").eq("id", b.data!.id)).data).toHaveLength(0);
    expect((await student.rpc("register_for_event", { p_event: b.data!.id })).error).not.toBeNull();
    expect((await student4.rpc("register_for_event", { p_event: b.data!.id })).data).toBe("registered");
  });
});
