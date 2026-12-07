"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { installmentSchema, paymentSchema } from "@/lib/validation";
import { takeFile } from "@/lib/storage";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function recordPayment(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(paymentSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: fee } = await supabase.from("fees").select("total_amount, amount_paid, waived_amount").eq("id", v.fee_id).single();
  if (!fee) return fail("Fee record not found.");
  const balance = Number(fee.total_amount) - Number(fee.amount_paid) - Number(fee.waived_amount);
  if (v.amount > balance + 0.001) return fail(`Amount is more than the remaining balance (₹${balance.toFixed(0)}).`, { amount: ["Exceeds balance"] });
  const { data, error } = await supabase.from("payment_records").insert({ ...v, reference_number: v.reference_number ?? null, notes: v.notes ?? null, recorded_by: user.id }).select("receipt_number").single();
  if (error) return dbError(error);
  return ok(`Payment recorded. Receipt ${data.receipt_number}.`);
}

export async function voidPayment(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), fee_id: z.guid(), void_reason: z.string().min(5, "Give a reason") }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("payment_records").update({ is_void: true, void_reason: parsed.data.void_reason }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok("Payment voided. It stays in the history but no longer counts.");
}

export async function applyWaiver(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ fee_id: z.guid(), waived_amount: z.coerce.number().min(0), waiver_reason: z.string().min(5, "Document the reason for the waiver").max(1000) }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: fee } = await supabase.from("fees").select("total_amount, amount_paid").eq("id", v.fee_id).single();
  if (!fee) return fail("Fee record not found.");
  if (v.waived_amount > Number(fee.total_amount) - Number(fee.amount_paid)) return fail("Waiver cannot exceed the unpaid amount.", { waived_amount: ["Too large"] });
  const doc = await takeFile(supabase, formData, "document", "admin-files", `waivers/${v.fee_id}`, ["pdf", "png", "jpg"]);
  if (doc && "error" in doc) return fail(doc.error, { document: [doc.error] });
  const docPath = doc?.file.path;
  const { error } = await supabase.from("fees").update({ waived_amount: v.waived_amount, waiver_reason: v.waiver_reason, ...(docPath ? { waiver_document_path: docPath } : {}) }).eq("id", v.fee_id);
  if (error) return dbError(error);
  return ok(v.waived_amount > 0 ? "Waiver applied and documented." : "Waiver removed.");
}

export async function updateFeeTerms(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ fee_id: z.guid(), total_amount: z.coerce.number().min(0).max(10_000_000), due_date: z.string().optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("fees").update({ total_amount: parsed.data.total_amount, due_date: parsed.data.due_date || null }).eq("id", parsed.data.fee_id);
  if (error) return dbError(error);
  return ok("Fee terms updated.");
}

/** Admin: add or change one installment of a fee's payment plan. The database refuses a plan above the payable fee. */
export async function saveInstallment(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(installmentSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, ...v } = parsed.data;
  const payload = { ...v, label: v.label ?? null, notes: v.notes ?? null };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("fee_installments").update(payload).eq("id", id).eq("fee_id", v.fee_id)
    : await supabase.from("fee_installments").insert({ ...payload, created_by: user.id });
  if (error) {
    if (error.code === "23505") return fail("Another installment already uses that number.", { position: ["Already used"] });
    if (error.code === "23514") return fail("The installments would add up to more than the fee still payable (total minus waiver).", { amount: ["Too much"] });
    return dbError(error);
  }
  return ok(id ? "Installment updated." : "Installment added.");
}

export async function deleteInstallment(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), fee_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("fee_installments").delete().eq("id", parsed.data.id).eq("fee_id", parsed.data.fee_id);
  if (error) return dbError(error);
  return ok("Installment removed.");
}
