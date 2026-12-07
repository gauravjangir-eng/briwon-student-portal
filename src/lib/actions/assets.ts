"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ASSET_CONDITIONS, assetSchema, assignSchema } from "@/lib/erp-validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function saveAsset(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(assetSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  // purchase details are stored only when typed in; empty means "not recorded"
  const row = {
    name: v.name, category: v.category, brand_model: v.brand_model ?? null, serial_number: v.serial_number ?? null, location: v.location ?? null,
    condition: v.condition, purchase_date: v.purchase_date ?? null, purchase_price: v.purchase_price ?? null, warranty_until: v.warranty_until ?? null,
    supplier: v.supplier ?? null, invoice_ref: v.invoice_ref ?? null, notes: v.notes ?? null,
  };
  const supabase = await createClient();
  if (v.id) {
    const { error } = await supabase.from("assets").update({ ...row, ...(v.status ? { status: v.status } : {}) }).eq("id", v.id);
    if (error) return error.code === "23505" ? fail("Another asset has this serial number.", { serial_number: ["Already used"] }) : dbError(error);
    return ok("Saved.");
  }
  const { data, error } = await supabase.from("assets").insert(row).select("id, asset_tag").single();
  if (error) return error.code === "23505" ? fail("Another asset has this serial number.", { serial_number: ["Already used"] }) : dbError(error);
  return ok(`Added as ${data.asset_tag}.`, { id: data.id });
}

export async function assignAsset(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(assignSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_asset", { p_asset: v.asset_id, p_profile: v.profile_id ?? null!, p_batch: v.batch_id ?? null!, p_location: v.location ?? "", p_due: v.due_back ?? null!, p_notes: v.notes ?? "" });
  if (error) return dbError(error);
  return ok("Assigned.");
}

export async function returnAsset(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ asset_id: z.guid(), condition: z.enum(ASSET_CONDITIONS, "Choose the condition"), notes: z.string().max(1000).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("return_asset", { p_asset: parsed.data.asset_id, p_condition: parsed.data.condition, p_notes: parsed.data.notes ?? "" });
  if (error) return dbError(error);
  return ok("Returned.");
}

export async function openRepair(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ asset_id: z.guid(), issue: z.string().min(3, "Describe the problem").max(1000), vendor: z.string().max(150).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("asset_maintenance_open", { p_asset: parsed.data.asset_id, p_issue: parsed.data.issue, p_vendor: parsed.data.vendor ?? "" });
  if (error) return dbError(error);
  return ok("Repair logged.");
}

export async function closeRepair(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), resolution: z.string().min(3, "Write what was done").max(1000), cost: z.coerce.number("Enter an amount").min(0).max(10_000_000).optional(), condition: z.enum(ASSET_CONDITIONS, "Choose the condition") }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("asset_maintenance_close", { p_id: v.id, p_resolution: v.resolution, p_cost: v.cost ?? null!, p_condition: v.condition });
  if (error) return dbError(error);
  return ok("Repair closed.");
}
