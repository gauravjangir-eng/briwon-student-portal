import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadKnowledge, respond, suggestionsFor } from "@/lib/ai/responder";
import type { Role } from "@/lib/ai/matcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Briwon AI — the free inbuilt Briwon Academy Assistant. Answers come from the academy's own
 * knowledge base and the signed-in person's own records (read with their session, so Row Level
 * Security applies). No external AI service, API key or billing is used.
 */

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4000) })).min(1).max(30),
  path: z.string().max(300).default("/"),
});

// 40 questions per person per 5 minutes. The database count (assistant_rate_check) holds across every
// server instance; this in-memory count is the fallback if the database check is unavailable.
const WINDOW_MS = 5 * 60 * 1000;
const LIMIT = 40;
const hits = new Map<string, number[]>();
function rateLimited(userId: string) {
  const now = Date.now();
  // Forget people who have not asked anything for a while, so the list never grows without limit.
  if (hits.size > 2000) for (const [id, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(id);
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(userId, recent);
  return recent.length > LIMIT;
}

const fail = (code: string, message: string, status: number) => NextResponse.json({ code, message }, { status });

/** Tells the chat panel the assistant is ready, and which questions to suggest for this person. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail("unauthorized", "Please sign in again.", 401);
  const entries = await loadKnowledge(await createClient());
  return NextResponse.json(
    { status: "ok", mode: "inbuilt", message: "Briwon Academy Assistant — Free Inbuilt Assistant", suggestions: suggestionsFor(entries, user.role as Role) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return fail("unauthorized", "Please sign in again.", 401);

  let body: z.infer<typeof Body>;
  try { body = Body.parse(await request.json()); } catch { return fail("bad_request", "That message could not be read. Please try again.", 400); }
  const last = body.messages.at(-1)!;
  if (last.role !== "user") return fail("bad_request", "The last message must be a question.", 400);
  const supabase = await createClient();
  const { data: allowed, error: limitError } = await supabase.rpc("assistant_rate_check");
  const limited = limitError ? rateLimited(user.id) : allowed === false;
  if (limited) return fail("rate_limited", "You're asking very quickly. Please wait a minute and try again.", 429);

  try {
    const reply = await respond({ text: last.content, user, supabase });
    // Same format the chat panel already reads: the answer text, then an optional action card.
    // A page to open comes after "\u0000NAV" (only portal paths; the panel checks it again).
    const nav = reply.navigate && reply.navigate.startsWith("/") && !reply.navigate.startsWith("//") ? `\u0000NAV${reply.navigate}` : "";
    const out = `${reply.text}${nav}${reply.proposal ? `\u0000ACTION${JSON.stringify(reply.proposal)}` : ""}`;
    return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    console.error("[assistant]", e instanceof Error ? e.name : typeof e);
    return fail("server_error", "Briwon Assistant couldn't answer just now. Please try again.", 500);
  }
}
