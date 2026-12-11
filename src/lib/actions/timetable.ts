"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { availabilitySchema, holidaySchema } from "@/lib/erp-validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function createHoliday(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(holidaySchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("holidays").insert({ holiday_date: v.holiday_date, name: v.name, batch_id: v.batch_id ?? null, notes: v.notes ?? null, created_by: user.id });
  if (error) return error.code === "23505" ? fail("A holiday already exists on that day for this batch / the academy.") : dbError(error);
  return ok("Holiday added. New classes cannot be booked on that day.");
}

export async function deleteHoliday(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("holidays").delete().eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok("Holiday removed. Cancelled classes stay cancelled; restore them from the session page if needed.");
}

export async function cancelHolidaySessions(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_sessions_for_holiday", { p_holiday: parsed.data.id });
  if (error) return dbError(error);
  return ok(data ? `${data} class(es) cancelled. Students were notified.` : "No scheduled classes on that day.");
}

export async function addAvailability(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "trainer");
  const parsed = parseForm(availabilitySchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (user.role === "trainer" && v.trainer_id !== user.trainerId) return fail("You can only change your own availability.");
  const supabase = await createClient();
  const { error } = await supabase.from("trainer_availability").insert({ trainer_id: v.trainer_id, weekday: v.weekday, start_time: v.start_time, end_time: v.end_time, note: v.note ?? null });
  if (error) return dbError(error);
  return ok("Availability saved.");
}

export async function removeAvailability(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  // RLS: a mentor can only delete their own rows; the select confirms something was removed.
  const { data, error } = await supabase.from("trainer_availability").delete().eq("id", parsed.data.id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return fail("Not found or not yours.");
  return ok("Availability removed.");
}
