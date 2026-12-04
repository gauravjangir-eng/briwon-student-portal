import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate, formatDateTime, formatTime, paymentMethodLabel } from "@/lib/utils";
import { PROPOSAL_TITLES, parseProposal, type Proposal, type ProposalKind } from "./proposals";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Helpers for Briwon AI's actions (admin, mentor and student). Lookups run with the admin's own Supabase session,
 * so Row Level Security still applies. A proposal never writes: it becomes a confirmation card,
 * and only the admin's "Confirm & save" runs the change (src/lib/actions/assistant.ts).
 */

/** Keeps PostgREST filter syntax out of a search term. */
export const cleanTerm = (s: unknown) => String(s ?? "").replace(/[%,()*\\]/g, " ").trim().slice(0, 80);

/**
 * Validates a prepared change and turns it into a confirmation card with readable names.
 * Returns a readable error when something is off.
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
    if (!who) return { error: "That student was not found." };
    rows.push({ label: "Student", value: who }, { label: "Points", value: `+${v.points}` }, { label: "Reason", value: String(v.reason) });
  } else if (kind === "mark_attendance") {
    const { data: s } = await supabase.from("class_sessions").select("title, starts_at, batches(code)").eq("id", v.session_id as string).maybeSingle();
    if (!s) return { error: "That class session was not found." };
    const entries = v.entries as { student_id: string; status: string }[];
    const { data: people } = await supabase.from("students").select("id, full_name").in("id", entries.map((e) => e.student_id));
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    const missing = entries.filter((e) => !names.has(e.student_id));
    if (missing.length) return { error: `Some students were not found in this batch.` };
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
      if (!b) return { error: "That batch was not found." };
      audience = `Batch ${b.code}`;
    }
    rows.push({ label: "Title", value: String(v.title) }, { label: "Message", value: String(v.body) }, { label: "Audience", value: audience });
    if (v.is_pinned) rows.push({ label: "Pinned", value: "Yes" });
  } else if (kind === "record_payment") {
    const { data: fee } = await supabase.from("fees").select("total_amount, amount_paid, waived_amount, students(full_name, student_code)").eq("id", v.fee_id as string).maybeSingle();
    if (!fee) return { error: "That fee record was not found." };
    const balance = Number(fee.total_amount) - Number(fee.amount_paid) - Number(fee.waived_amount);
    if (Number(v.amount) > balance + 0.001) return { error: `The amount is more than the remaining balance (${formatCurrency(balance)}).` };
    rows.push(
      { label: "Student", value: fee.students ? `${fee.students.full_name} (${fee.students.student_code})` : "—" },
      { label: "Amount", value: formatCurrency(Number(v.amount)) },
      { label: "Method", value: paymentMethodLabel(String(v.method)) },
      { label: "Paid on", value: formatDate(String(v.paid_on)) },
      { label: "Balance after", value: formatCurrency(Math.max(0, balance - Number(v.amount))) },
    );
    if (v.reference_number) rows.push({ label: "Reference", value: String(v.reference_number) });
  } else if (kind === "review_leave") {
    const ids = v.ids as string[];
    const { data: list } = await supabase.from("leave_requests").select("id, start_date, end_date, reason, status, students(full_name)").in("id", ids);
    const pending = (list ?? []).filter((l) => l.status === "pending");
    if (pending.length !== ids.length) return { error: "Some of these leave requests were not found or are already reviewed." };
    rows.push({ label: "Decision", value: v.status === "approved" ? "Approve" : "Reject" });
    for (const l of pending.slice(0, 12)) rows.push({ label: l.students?.full_name ?? "Student", value: `${formatDate(l.start_date)}${l.end_date !== l.start_date ? ` – ${formatDate(l.end_date)}` : ""} · ${l.reason}` });
    if (pending.length > 12) rows.push({ label: "More", value: `+${pending.length - 12} more request(s)` });
    if (v.note) rows.push({ label: "Note", value: String(v.note) });
  } else if (kind === "request_leave") {
    rows.push({ label: "From", value: formatDate(String(v.start_date)) }, { label: "To", value: formatDate(String(v.end_date)) }, { label: "Reason", value: String(v.reason) });
  } else if (kind === "punch_in") {
    const { data: s } = await supabase.from("class_sessions").select("title, starts_at, ends_at, batches(code)").eq("id", v.session_id as string).maybeSingle();
    if (!s) return { error: "That class was not found." };
    rows.push({ label: "Class", value: `${s.title} · ${s.batches?.code ?? ""}` }, { label: "Time", value: `${formatTime(s.starts_at)} – ${formatTime(s.ends_at)}` },
      { label: "Check", value: v.needs_location ? "Your location is read once when you press PUNCH IN" : "Academy WiFi is checked by the server" });
  } else {
    const [{ data: c }, { data: b }] = await Promise.all([
      supabase.from("courses").select("*").eq("id", v.course_id as string).maybeSingle(),
      supabase.from("batches").select("code, course_id").eq("id", v.batch_id as string).maybeSingle(),
    ]);
    if (!c) return { error: "That course was not found." };
    if (!b) return { error: "That batch was not found." };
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
    rows.push({ label: "Portal login", value: v.send_invite ? "Create username & password now" : "Later" });
  }
  return { proposal: { kind, title: PROPOSAL_TITLES[kind], input: v, rows, key: crypto.randomUUID() } };
}
