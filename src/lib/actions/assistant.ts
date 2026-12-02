"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isProposalKind, parseProposal } from "@/lib/ai/proposals";
import { admitStudent } from "./admin";
import { markAttendance } from "./academics";
import { createAnnouncement } from "./common";
import { awardBonus } from "./points";
import { fail, type ActionResult } from "./result";

/**
 * Runs a change that Briwon AI prepared, after the admin pressed "Confirm & save" on its card.
 * Admins only. The input is validated again here and then handed to the same server action the
 * portal's own forms use, so every existing check (role, database rules, audit log) still applies.
 */
export async function runAssistantAction(kind: string, input: unknown, key: string): Promise<ActionResult> {
  await requireRole("admin");
  if (!isProposalKind(kind)) return fail("Unknown action.");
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
      if (v.send_invite) fd.set("send_invite", "on");
      // The admission form picks the new record's id up front (for document uploads); the key plays that role here.
      set("student_id", key);
      return admitStudent(null, fd);
    }
  }
}
