import { NextResponse } from "next/server";
import { env, isSupabaseConfigured, supabaseProblems } from "@/lib/env";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { aiConfig } from "@/lib/ai/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deployment check: which commit is running and whether each setting is present and working.
 * Reports only yes/no and variable names, never a value. Open /api/health on a deployment to verify it.
 */
export async function GET() {
  let supabaseReachable: boolean | null = null;
  let supabaseKeyAccepted: boolean | null = null;
  if (isSupabaseConfigured) {
    try {
      // Auth settings answer 200 only when the public key belongs to this project.
      const r = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: env.supabaseAnonKey },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      supabaseReachable = true;
      supabaseKeyAccepted = r.ok;
    } catch {
      supabaseReachable = false;
    }
  }
  const supabaseOk = isSupabaseConfigured && supabaseKeyAccepted === true;
  return NextResponse.json(
    {
      ok: supabaseOk,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      siteUrl: env.siteUrl,
      supabase: { configured: isSupabaseConfigured, problems: supabaseProblems, reachable: supabaseReachable, keyAccepted: supabaseKeyAccepted },
      serviceRoleKey: hasServiceRoleKey(),
      assistant: { configured: aiConfig().configured },
    },
    { status: supabaseOk ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
