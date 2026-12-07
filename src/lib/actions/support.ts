"use server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { takeFile } from "@/lib/storage";
import { ticketReplySchema, ticketSchema, ticketUpdateSchema } from "@/lib/erp-validation";
import { z } from "zod";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;
const ATTACH = ["pdf", "png", "jpg", "webp", "txt"];

export async function createTicket(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole();
  const parsed = parseForm(ticketSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("support_tickets").insert({ requester_id: user.id, category: v.category, priority: v.priority, subject: v.subject, description: v.description }).select("id, ticket_no").single();
  if (error) return dbError(error);
  return ok(`Ticket ${data.ticket_no} created. You will be notified when staff reply.`, { id: data.id });
}

export async function replyToTicket(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole();
  const parsed = parseForm(ticketReplySchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.is_internal && user.role === "student") return fail("Students cannot add staff notes.");
  const supabase = await createClient();
  const { data: t } = await supabase.from("support_tickets").select("id, status").eq("id", v.ticket_id).maybeSingle();
  if (!t) return fail("Ticket not found.");
  const file = await takeFile(supabase, formData, "attachment", "support-files", v.ticket_id, ATTACH);
  if (file && "error" in file) return fail(file.error, { attachment: [file.error] });
  const { error } = await supabase.from("support_ticket_messages").insert({
    ticket_id: v.ticket_id, author_id: user.id, body: v.body, is_internal: v.is_internal,
    attachment_path: file?.file.path ?? null, attachment_name: file?.file.name ?? null,
  });
  if (error) return error.code === "42501" ? fail(t.status === "closed" ? "This ticket is closed. Reopen it to reply." : "You cannot reply to this ticket.") : dbError(error);
  return ok(v.is_internal ? "Staff note added." : "Reply sent.");
}

export async function updateTicket(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(ticketUpdateSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_support_ticket", {
    p_ticket: v.ticket_id, p_status: v.status ?? null!, p_priority: v.priority ?? null!,
    p_assigned_to: v.assigned_to && v.assigned_to !== "none" ? v.assigned_to : null!, p_unassign: v.assigned_to === "none",
    p_resolution_note: v.resolution_note ?? null!,
  });
  if (error) return dbError(error);
  return ok("Ticket updated.");
}

/** The person who raised the ticket closes it or reopens it. */
export async function closeOrReopenMyTicket(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole();
  const parsed = parseForm(z.object({ ticket_id: z.guid(), status: z.enum(["closed", "open"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_support_ticket", { p_ticket: parsed.data.ticket_id, p_status: parsed.data.status });
  if (error) return dbError(error);
  return ok(parsed.data.status === "closed" ? "Ticket closed." : "Ticket reopened.");
}
