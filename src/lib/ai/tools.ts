import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import { academyLocalToIso, formatDateTime, todayInAcademy } from "@/lib/utils";
import { PROPOSAL_TITLES, parseProposal, type Proposal, type ProposalKind } from "./proposals";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Tool = Anthropic.Beta.Messages.BetaTool;

/**
 * Tools for Briwon AI. Lookups are read-only and run with the admin's own Supabase session,
 * so Row Level Security still applies. "propose_*" tools never write: they end the AI's turn
 * and show the admin a confirmation card.
 */

const obj = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "object" as const, properties, required, additionalProperties: false });

export const LOOKUP_TOOLS: Tool[] = [
  {
    name: "find_students",
    description: "Search students by name, Student ID (e.g. BRI-2026-0001), email or phone. Returns up to 10 matches with their id, Student ID, name, status and batch codes. Use it to get the student_id before proposing points or attendance for a named student.",
    input_schema: obj({ query: { type: "string", description: "Part of the name, Student ID, email or phone." } }, ["query"]),
  },
  {
    name: "list_courses",
    description: "List courses with their id and name (and fee when the portal has one).",
    input_schema: obj({}),
  },
  {
    name: "list_batches",
    description: "List batches with id, code, name, course and status. Optionally filter by text in the code or name.",
    input_schema: obj({ query: { type: "string", description: "Optional text in the batch code or name." } }),
  },
  {
    name: "find_sessions",
    description: "Find class sessions on a date (India time) and/or for a batch. Returns id, title, batch, start time and status. Use it to get session_id before proposing attendance.",
    input_schema: obj({
      date: { type: "string", description: "YYYY-MM-DD in India time. Defaults to today." },
      batch_id: { type: "string", description: "Optional batch id from list_batches." },
    }),
  },
  {
    name: "session_roster",
    description: "List the active students of a session's batch with their current attendance status for that session.",
    input_schema: obj({ session_id: { type: "string" } }, ["session_id"]),
  },
];

export const PROPOSE_TOOLS: Tool[] = [
  {
    name: "propose_award_points",
    description: "Prepare a bonus points award for one student. The admin must confirm on a card before anything is saved.",
    input_schema: obj({
      student_id: { type: "string", description: "id from find_students" },
      points: { type: "integer", minimum: 1, maximum: 100 },
      reason: { type: "string", description: "At least 5 characters, shown to the student." },
    }, ["student_id", "points", "reason"]),
  },
  {
    name: "propose_mark_attendance",
    description: "Prepare attendance for one session (one or many students). The admin must confirm on a card before anything is saved.",
    input_schema: obj({
      session_id: { type: "string", description: "id from find_sessions" },
      entries: {
        type: "array",
        items: obj({ student_id: { type: "string" }, status: { type: "string", enum: ["present", "late", "absent", "excused"] } }, ["student_id", "status"]),
      },
      reason: { type: "string", description: "Optional note, required by the portal when changing attendance that was already saved." },
    }, ["session_id", "entries"]),
  },
  {
    name: "propose_announcement",
    description: "Prepare an announcement. The admin must confirm on a card before it is published.",
    input_schema: obj({
      title: { type: "string" },
      body: { type: "string" },
      audience: { type: "string", enum: ["all", "students", "trainers", "batch"] },
      batch_id: { type: "string", description: "Required when audience is batch." },
      is_pinned: { type: "boolean" },
    }, ["title", "body", "audience"]),
  },
  {
    name: "propose_admit_student",
    description: "Prepare a new student admission. Ask the admin for any missing required detail first; never invent an email or phone number. The admin must confirm on a card before the student is created.",
    input_schema: obj({
      full_name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      course_id: { type: "string", description: "id from list_courses" },
      batch_id: { type: "string", description: "id from list_batches, a batch of that course" },
      admission_date: { type: "string", description: "YYYY-MM-DD, today unless the admin says otherwise" },
      emergency_contact_name: { type: "string" },
      emergency_contact_phone: { type: "string" },
      fee_amount: { type: "number", description: "Optional. Leave out to use the course fee." },
      date_of_birth: { type: "string", description: "Optional YYYY-MM-DD" },
      address: { type: "string" },
      send_invite: { type: "boolean", description: "Email a portal invitation (default true)." },
    }, ["full_name", "email", "phone", "course_id", "batch_id", "admission_date", "emergency_contact_name", "emergency_contact_phone"]),
  },
];

export const ASSISTANT_TOOLS: Tool[] = [...LOOKUP_TOOLS, ...PROPOSE_TOOLS];

export const PROPOSE_KIND: Record<string, ProposalKind> = {
  propose_award_points: "award_points",
  propose_mark_attendance: "mark_attendance",
  propose_announcement: "announcement",
  propose_admit_student: "admit_student",
};

/** Keeps PostgREST filter syntax out of a search term. */
export const cleanTerm = (s: unknown) => String(s ?? "").replace(/[%,()*\\]/g, " ").trim().slice(0, 80);

const isGuid = (v: unknown): v is string => z.guid().safeParse(v).success;

/** Runs a read-only lookup. Returns JSON text for the model. */
export async function runLookup(supabase: Supabase, name: string, input: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "find_students": {
      const t = cleanTerm(input.query);
      if (t.length < 2) return JSON.stringify({ error: "Give at least 2 characters to search." });
      const { data, error } = await supabase.from("students")
        .select("id, student_code, full_name, status, enrollments(status, batches(code))")
        .is("archived_at", null)
        .or(`full_name.ilike.%${t}%,student_code.ilike.%${t}%,email.ilike.%${t}%,phone.ilike.%${t}%`)
        .order("full_name").limit(10);
      if (error) throw error;
      return JSON.stringify((data ?? []).map((s) => ({
        id: s.id, student_id: s.student_code, name: s.full_name, status: s.status,
        batches: (s.enrollments ?? []).filter((e) => e.status === "active").map((e) => e.batches?.code).filter(Boolean),
      })));
    }
    case "list_courses": {
      const { data, error } = await supabase.from("courses").select("*").order("name").limit(50);
      if (error) throw error;
      return JSON.stringify((data ?? []).map((c: Record<string, unknown>) => ({ id: c.id, name: c.name, ...(c.fee_amount != null ? { fee: c.fee_amount } : {}) })));
    }
    case "list_batches": {
      const t = cleanTerm(input.query);
      let q = supabase.from("batches").select("id, code, name, status, course_id, courses(name)").order("start_date", { ascending: false }).limit(30);
      if (t) q = q.or(`code.ilike.%${t}%,name.ilike.%${t}%`);
      const { data, error } = await q;
      if (error) throw error;
      return JSON.stringify((data ?? []).map((b) => ({ id: b.id, code: b.code, name: b.name, status: b.status, course_id: b.course_id, course: b.courses?.name })));
    }
    case "find_sessions": {
      const day = typeof input.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayInAcademy();
      let q = supabase.from("class_sessions").select("id, title, starts_at, status, batch_id, batches(code)")
        .gte("starts_at", academyLocalToIso(day, "00:00")).lte("starts_at", academyLocalToIso(day, "23:59"))
        .order("starts_at").limit(20);
      if (isGuid(input.batch_id)) q = q.eq("batch_id", input.batch_id);
      const { data, error } = await q;
      if (error) throw error;
      return JSON.stringify({ date: day, sessions: (data ?? []).map((s) => ({ id: s.id, title: s.title, batch: s.batches?.code, starts: formatDateTime(s.starts_at), status: s.status })) });
    }
    case "session_roster": {
      if (!isGuid(input.session_id)) return JSON.stringify({ error: "session_id must be an id from find_sessions." });
      const { data: s, error } = await supabase.from("class_sessions").select("batch_id").eq("id", input.session_id).maybeSingle();
      if (error) throw error;
      if (!s) return JSON.stringify({ error: "Session not found." });
      const [{ data: roster }, { data: att }] = await Promise.all([
        supabase.from("enrollments").select("students(id, full_name, student_code)").eq("batch_id", s.batch_id).eq("status", "active"),
        supabase.from("attendance").select("student_id, status").eq("session_id", input.session_id),
      ]);
      const marked = new Map((att ?? []).map((a) => [a.student_id, a.status]));
      return JSON.stringify((roster ?? []).map((r) => r.students).filter(Boolean)
        .map((st) => ({ id: st!.id, student_id: st!.student_code, name: st!.full_name, current: marked.get(st!.id) ?? "not marked" })));
    }
    default:
      return JSON.stringify({ error: `Unknown tool ${name}` });
  }
}

/**
 * Validates a propose_* call and turns it into a confirmation card with readable names.
 * Returns an error string (sent back to the model so it can fix the call) when something is off.
 */
export async function buildProposal(supabase: Supabase, kind: ProposalKind, raw: unknown): Promise<{ proposal: Proposal } | { error: string }> {
  const parsed = parseProposal(kind, raw);
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.data;
  const rows: Proposal["rows"] = [];

  const studentLabel = async (id: string) => {
    const { data } = await supabase.from("students").select("full_name, student_code").eq("id", id).maybeSingle();
    return data ? `${data.full_name} (${data.student_code})` : null;
  };

  if (kind === "award_points") {
    const who = await studentLabel(v.student_id as string);
    if (!who) return { error: "student_id not found. Use find_students first." };
    rows.push({ label: "Student", value: who }, { label: "Points", value: `+${v.points}` }, { label: "Reason", value: String(v.reason) });
  } else if (kind === "mark_attendance") {
    const { data: s } = await supabase.from("class_sessions").select("title, starts_at, batches(code)").eq("id", v.session_id as string).maybeSingle();
    if (!s) return { error: "session_id not found. Use find_sessions first." };
    const entries = v.entries as { student_id: string; status: string }[];
    const { data: people } = await supabase.from("students").select("id, full_name").in("id", entries.map((e) => e.student_id));
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    const missing = entries.filter((e) => !names.has(e.student_id));
    if (missing.length) return { error: `Unknown student_id(s): ${missing.map((m) => m.student_id).join(", ")}. Use session_roster.` };
    rows.push({ label: "Session", value: `${s.title} · ${s.batches?.code ?? ""} · ${formatDateTime(s.starts_at)}` });
    for (const st of ["present", "late", "absent", "excused"]) {
      const list = entries.filter((e) => e.status === st).map((e) => names.get(e.student_id)!);
      if (list.length) rows.push({ label: `${st[0]!.toUpperCase()}${st.slice(1)} (${list.length})`, value: list.join(", ") });
    }
    if (v.reason) rows.push({ label: "Note", value: String(v.reason) });
  } else if (kind === "announcement") {
    let audience = String(v.audience);
    if (v.audience === "batch") {
      const { data: b } = await supabase.from("batches").select("code").eq("id", v.batch_id as string).maybeSingle();
      if (!b) return { error: "batch_id not found. Use list_batches." };
      audience = `Batch ${b.code}`;
    }
    rows.push({ label: "Title", value: String(v.title) }, { label: "Message", value: String(v.body) }, { label: "Audience", value: audience });
    if (v.is_pinned) rows.push({ label: "Pinned", value: "Yes" });
  } else {
    const [{ data: c }, { data: b }] = await Promise.all([
      supabase.from("courses").select("*").eq("id", v.course_id as string).maybeSingle(),
      supabase.from("batches").select("code, course_id").eq("id", v.batch_id as string).maybeSingle(),
    ]);
    if (!c) return { error: "course_id not found. Use list_courses." };
    if (!b) return { error: "batch_id not found. Use list_batches." };
    if (b.course_id !== v.course_id) return { error: "That batch belongs to a different course." };
    const course = c as Record<string, unknown>;
    rows.push(
      { label: "Name", value: String(v.full_name) }, { label: "Email", value: String(v.email) }, { label: "Phone", value: String(v.phone) },
      { label: "Course / batch", value: `${course.name} · ${b.code}` }, { label: "Admission date", value: String(v.admission_date) },
      { label: "Emergency contact", value: `${v.emergency_contact_name}, ${v.emergency_contact_phone}` },
    );
    if (v.fee_amount != null) rows.push({ label: "Fee (₹)", value: String(v.fee_amount) });
    if (v.date_of_birth) rows.push({ label: "Date of birth", value: String(v.date_of_birth) });
    if (v.address) rows.push({ label: "Address", value: String(v.address) });
    rows.push({ label: "Send invitation", value: v.send_invite ? "Yes" : "No" });
  }
  return { proposal: { kind, title: PROPOSAL_TITLES[kind], input: v, rows, key: crypto.randomUUID() } };
}
