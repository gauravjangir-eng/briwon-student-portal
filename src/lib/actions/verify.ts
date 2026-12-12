"use server";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { clientIpFromHeaders } from "@/lib/network";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";

export type VerifyState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "found"; cert: { certificate_number: string; student_name: string; course_name: string; completion_date: string; grade: string; status: string } };

// Rate limits for number + name checks
const PER_IP = { max: 10, minutes: 15 };        // any attempts from one network
const PER_NUMBER = { max: 5, minutes: 60 };     // failed attempts against one certificate number

const schema = z.object({
  number: z.string().trim().regex(/^[a-z]{2,10}-cert-\d{4}-\d{3,6}$/i, "Enter the certificate number as printed, e.g. BRI-CERT-2026-0001"),
  name: z.string().trim().min(2, "Enter the holder's full name as printed").max(120),
});

const NOT_FOUND = "No certificate matches that number and name. Check both exactly as printed on the certificate.";

export async function verifyCertificate(_: VerifyState, formData: FormData): Promise<VerifyState> {
  const raw = String(formData.get("number") ?? "").trim().slice(0, 300);
  // A pasted QR / verification link goes straight to its page (the token cannot be guessed).
  const token = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (token) redirect(`/verify/${token[0].toLowerCase()}`);

  const parsed = schema.safeParse({ number: raw, name: formData.get("name") ?? "" });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]!.message };
  if (!hasServiceRoleKey()) return { status: "error", message: "Verification is not available right now. Please try again later." };

  const number = parsed.data.number.toUpperCase();
  const h = await headers();
  // Same trusted reading as sign-in and the join form (Vercel sets x-real-ip; the browser cannot).
  const ip = clientIpFromHeaders(h) ?? "unknown";
  const ipHash = createHash("sha256").update(`briwon-verify:${ip}`).digest("hex");
  const supabase = createAdminClient();

  const since = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const [{ count: byIp }, { count: byNumber }] = await Promise.all([
    supabase.from("certificate_verification_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since(PER_IP.minutes)),
    supabase.from("certificate_verification_attempts").select("id", { count: "exact", head: true }).eq("certificate_number", number).eq("success", false).gte("created_at", since(PER_NUMBER.minutes)),
  ]);
  if ((byIp ?? 0) >= PER_IP.max || (byNumber ?? 0) >= PER_NUMBER.max) {
    return { status: "error", message: "Too many verification attempts. Please wait a while and try again, or scan the QR code on the certificate." };
  }

  const { data } = await supabase.rpc("verify_certificate_by_number", { p_number: number, p_name: parsed.data.name });
  const cert = data?.[0];
  await supabase.from("certificate_verification_attempts").insert({ ip_hash: ipHash, certificate_number: number, success: !!cert });
  // Keep the attempts table small
  if (Math.random() < 0.05) await supabase.from("certificate_verification_attempts").delete().lt("created_at", since(24 * 60));
  return cert ? { status: "found", cert } : { status: "error", message: NOT_FOUND };
}
