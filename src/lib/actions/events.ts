"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { eventSchema } from "@/lib/erp-validation";
import { academyLocalToIso } from "@/lib/utils";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function saveEvent(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(eventSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.registration_required && !v.id && new Date(academyLocalToIso(v.date, v.start_time)).getTime() < Date.now()) {
    return fail("An event with registration must be in the future.", { date: ["Choose a future date"] });
  }
  const row = {
    title: v.title, description: v.description ?? null, kind: v.kind,
    starts_at: academyLocalToIso(v.date, v.start_time), ends_at: academyLocalToIso(v.date, v.end_time),
    location: v.location ?? null, meeting_url: v.meeting_url ?? null, batch_id: v.batch_id ?? null,
    registration_required: v.registration_required, capacity: v.registration_required ? v.capacity ?? null : null,
    registration_deadline: v.registration_required && v.registration_deadline ? academyLocalToIso(v.registration_deadline, "23:59") : null,
  };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("academy_events").update(row).eq("id", v.id)
    : await supabase.from("academy_events").insert({ ...row, status: v.publish ? "published" : "draft", created_by: user.id });
  if (error) return dbError(error);
  return ok(v.id ? "Event updated." : v.publish ? "Event published. Everyone in the audience was notified." : "Event saved as a draft. Publish it when the details are confirmed.");
}

export async function setEventStatus(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), status: z.enum(["published", "cancelled"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data: e } = await supabase.from("academy_events").select("status").eq("id", parsed.data.id).maybeSingle();
  if (!e) return fail("Event not found.");
  if (parsed.data.status === "published" && e.status !== "draft") return fail("Only a draft can be published.");
  const { error } = await supabase.from("academy_events").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok(parsed.data.status === "published" ? "Event published and notifications sent." : "Event cancelled. Everyone was notified.");
}

export async function registerForEvent(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole();
  const parsed = parseForm(z.object({ id: z.guid(), cancel: z.enum(["0", "1"]).default("0") }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_for_event", { p_event: parsed.data.id, p_cancel: parsed.data.cancel === "1" });
  if (error) return dbError(error);
  return ok(data === "cancelled" ? "Registration cancelled." : data === "already_registered" ? "You are already registered." : "You are registered.");
}
