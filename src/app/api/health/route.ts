import { NextResponse } from "next/server";
import { env, isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Public health check: which server region answered and how long a round trip to Supabase takes
 * from there (Supabase's own auth health endpoint, public key only). Shows no data and no secrets.
 */
export async function GET() {
  const times: number[] = [];
  if (isSupabaseConfigured) {
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      try {
        await fetch(`${env.supabaseUrl}/auth/v1/health`, { headers: { apikey: env.supabaseAnonKey }, cache: "no-store" });
      } catch { /* network error: still report the time */ }
      times.push(Math.round(performance.now() - t));
    }
  }
  return NextResponse.json({ ok: true, region: process.env.VERCEL_REGION ?? "local", supabaseRoundTripMs: times });
}
