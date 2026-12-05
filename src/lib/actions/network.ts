"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { NETWORK_MODES, parseNetwork } from "@/lib/network";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";
import { clearSettingsCache } from "@/lib/queries";

type Prev = ActionResult | null;

const networkSchema = z.object({
  label: z.string().min(2, "Give it a name, e.g. Airtel WiFi").max(80),
  provider: z.enum(["airtel", "jio", "other"]),
  network: z.string().transform((v, ctx) => {
    const n = parseNetwork(v);
    if (!n) ctx.addIssue({ code: "custom", message: "Enter an IP address like 49.36.10.5, or a range like 49.36.10.0/24 or 2405:201:abcd:12::/64" });
    return n ?? "";
  }),
});

export async function addAcademyNetwork(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(networkSchema, formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("academy_networks").insert(parsed.data);
  if (error) return error.code === "23505" ? fail("This address is already in the list.", { network: ["Already added"] }) : dbError(error);
  return ok(`${parsed.data.label} added. Students on it can now check in.`);
}

export async function setAcademyNetworkActive(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), active: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("academy_networks").update({ is_active: parsed.data.active === "true" }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok(parsed.data.active === "true" ? "Network switched on." : "Network switched off.");
}

export async function removeAcademyNetwork(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("academy_networks").delete().eq("id", parsed.data.id);
  if (error) return dbError(error);
  return ok("Network removed.");
}

export async function saveCheckInNetworkMode(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ mode: z.enum(Object.keys(NETWORK_MODES) as [keyof typeof NETWORK_MODES, ...(keyof typeof NETWORK_MODES)[]]) }), formData);
  if (parsed.error) return parsed.error;
  const { mode } = parsed.data;
  const supabase = await createClient();
  if (mode !== "off") {
    if (!hasServiceRoleKey()) return fail("The WiFi check needs SUPABASE_SERVICE_ROLE_KEY on the server (Vercel environment variables). Add it, then switch this on.");
    const { count, error } = await supabase.from("academy_networks").select("id", { count: "exact", head: true }).eq("is_active", true);
    if (error) return dbError(error);
    if (!count) return fail("Add at least one academy WiFi network first, otherwise nobody could check in.");
  }
  const { error } = await supabase.from("academy_settings").update({ checkin_network_mode: mode }).eq("id", 1);
  if (error) return dbError(error);
  clearSettingsCache();
  return ok(mode === "off" ? "WiFi check switched off. Check-in uses GPS only." : `Saved: ${NETWORK_MODES[mode].label}.`);
}
