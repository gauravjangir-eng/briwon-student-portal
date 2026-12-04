"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PROPOSAL_ROLES, isProposalKind, parseProposal } from "@/lib/ai/proposals";
import { admitStudent } from "./admin";
import { markAttendance, reviewLeave } from "./academics";
import { recordPayment } from "./finance";
import { requestLeave } from "./student";
import { createAnnouncement } from "./common";
import { awardBonus } from "./points";
import { fail, type ActionResult } from "./result";

/**
 * Runs a change that Briwon AI prepared, after the person pressed "Confirm & save" on its card
 * (or said "haan / confirm" by voice). Each kind is allowed only for its roles (PROPOSAL_ROLES).
 * The input is validated again here and then handed to the same server action the portal's own
 * forms use, so every existing check (role, database rules, Row Level Security, audit log) still applies.
 */
export async function runAssistantAction(kind: string, input: unknown, key: string): Promise<ActionResult> {
  const user = await requireRole();
  if (!isProposalKind(kind)) return fail("Unknown action.");
  if (!PROPOSAL_ROLES[kind].includes(user.role)) return fail("Your account can't do this through Briwon AI.");
  if (kind === "punch_in") return fail("Press PUNCH IN on the card to check in.");
  if (!z.guid().safeParse(key).success) return fail("This card has expired. Ask Briwon AI again.");
  const parsed = parseProposal(kind, input);
  if (!parsed.ok) return fail(`Some details are not valid: ${parsed.error}`);
  const v = parsed.data;
  const fd = new FormData();
  const set = (k: string, val: unknown) => { if (val !== undefined && val !== null && val !== "") fd.set(k, String(val)); };

  switch (kind) {
    case "award_points":
      set("student_id", v.student_id); set("points", v.points); set("reason", v.reason); set("key", key);
      return awardBonus(null, fd);

    case "mark_attendance":
      set("session_id", v.session_id); set("reason", v.reason);
      for (const e of v.entries as { student_id: string; status: string }[]) fd.set(`status:${e.student_id}`, e.status);
      return markAttendance(null, fd);

    case "announcement":
      set("title", v.title); set("body", v.body); set("audience", v.audience); set("batch_id", v.batch_id);
      if (v.is_pinned) fd.set("is_pinned", "on");
      return createAnnouncement(null, fd);

    case "record_payment":
      for (const k of ["fee_id", "amount", "paid_on", "method", "reference_number", "notes"]) set(k, v[k]);
      return recordPayment(null, fd);

    case "review_leave": {
      // One by one through the same action as the Leave page; stops at the first failure.
      const ids = v.ids as string[];
      let done = 0;
      for (const id of ids) {
        const one = new FormData();
        one.set("id", id); one.set("status", String(v.status));
        if (v.note) one.set("note", String(v.note));
        const r = await reviewLeave(null, one);
        if (!r.ok) return fail(`${done ? `${done} of ${ids.length} saved, then: ` : ""}${r.message ?? "Could not save."}`);
        done++;
      }
      return { ok: true, message: `${done} leave request(s) ${v.status}.` };
    }

    case "request_leave":
      set("start_date", v.start_date); set("end_date", v.end_date); set("reason", v.reason);
      return requestLeave(null, fd);

    case "admit_student": {
      let fee = v.fee_amount as number | undefined;
      if (fee === undefined) {
        // Use the course fee when the admin did not name one (0 when the portal keeps no course fee).
        const supabase = await createClient();
        const { data } = await supabase.from("courses").select("*").eq("id", v.course_id as string).maybeSingle();
        const courseFee = Number((data as Record<string, unknown> | null)?.fee_amount);
        fee = Number.isFinite(courseFee) ? courseFee : 0;
      }
      for (const k of ["full_name", "email", "phone", "course_id", "batch_id", "admission_date", "emergency_contact_name", "emergency_contact_phone", "date_of_birth", "address"]) set(k, v[k]);
      set("fee_amount", fee);
      set("status", "active");
      // "Send invitation: yes" now means a working login right away (username + temporary password).
      fd.set("login_mode", v.send_invite ? "credentials" : "later");
      // The admission form picks the new record's id up front (for document uploads); the key plays that role here.
      set("student_id", key);
      return admitStudent(null, fd);
    }
  }
}
