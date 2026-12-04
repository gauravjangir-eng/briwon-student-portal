import "server-only";
import { headers } from "next/headers";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { clientIpFromHeaders } from "@/lib/network";

export type WifiCheck = "yes" | "no" | "not_configured" | "unavailable";

/**
 * Is this request coming from the Briwon academy WiFi (an active Airtel / Jio network in Admin →
 * Settings → Attendance WiFi)? Uses the public IP set by the host (Vercel), never anything the browser
 * sends. Briwon AI may punch in for a student only when this is "yes", whatever the check-in mode.
 */
export async function onAcademyWifi(): Promise<WifiCheck> {
  if (!hasServiceRoleKey()) return "unavailable";
  const admin = createAdminClient();
  const { count, error } = await admin.from("academy_networks").select("id", { count: "exact", head: true }).eq("is_active", true);
  if (error) return "unavailable";
  if (!count) return "not_configured";
  const ip = clientIpFromHeaders(await headers());
  if (!ip) return "no";
  const { data, error: rpcError } = await admin.rpc("ip_on_academy_network", { p_ip: ip });
  if (rpcError) {
    console.error("[ai punch] wifi", rpcError.code);
    return "unavailable";
  }
  return data ? "yes" : "no";
}

export const WIFI_MESSAGES: Record<Exclude<WifiCheck, "yes">, string> = {
  no: "Briwon AI can punch you in only on the **Briwon WiFi** (Airtel or Jio). Connect your phone to the academy WiFi (mobile data does not count) and say **punch in** again.",
  not_configured: "Briwon AI can punch in only on the Briwon WiFi, and the academy WiFi is not set up yet. Please tell the academy office, or use the **PUNCH IN** card on your Dashboard.",
  unavailable: "Briwon AI cannot check the Briwon WiFi right now. Please use the **PUNCH IN** card on your Dashboard.",
};
