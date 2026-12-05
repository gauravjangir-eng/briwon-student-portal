"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";
import { clearKnowledgeCache } from "@/lib/ai/responder";

type Prev = ActionResult | null;

const MISSING_TABLE = "The knowledge base table is not set up yet. Run the SQL file supabase/migrations/20261203000100_assistant_knowledge.sql once in the Supabase SQL editor.";
const missing = (code?: string) => code === "42P01" || code === "PGRST205";

const entrySchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,60}$/, "Use small letters, numbers and dashes, e.g. course-fees"),
  title: z.string().trim().min(3, "Write the question, e.g. What is the course fee?").max(200),
  keywords: z.string().max(1000).optional(),
  answer: z.string().trim().min(3, "Write the answer").max(6000),
  audience: z.enum(["all", "student", "staff"]).default("all"),
});

/** Adds an answer, or replaces the answer with the same slug (also built-in ones). Admins only. */
export async function saveKbEntry(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = parseForm(entrySchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const keywords = [...new Set((v.keywords ?? "").split(/[,\n]/).map((k) => k.trim().toLowerCase()).filter((k) => k.length >= 2))].slice(0, 40);
  const supabase = await createClient();
  const { error } = await supabase.from("assistant_kb_entries").upsert(
    { slug: v.slug, title: v.title, keywords, answer: v.answer, audience: v.audience, is_active: true, updated_at: new Date().toISOString(), updated_by: user.id },
    { onConflict: "slug" },
  );
  if (error) return missing(error.code) ? fail(MISSING_TABLE) : dbError(error);
  clearKnowledgeCache();
  return ok("Saved. Briwon Assistant uses this answer from now on.");
}

export async function setKbEntryActive(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid(), active: z.enum(["true", "false"]) }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("assistant_kb_entries").update({ is_active: parsed.data.active === "true", updated_at: new Date().toISOString() }).eq("id", parsed.data.id);
  if (error) return missing(error.code) ? fail(MISSING_TABLE) : dbError(error);
  clearKnowledgeCache();
  return ok(parsed.data.active === "true" ? "Answer switched on." : "Answer switched off. The assistant no longer uses it.");
}

/** Removes a saved answer. For a built-in slug, the built-in answer comes back. */
export async function deleteKbEntry(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("assistant_kb_entries").delete().eq("id", parsed.data.id);
  if (error) return missing(error.code) ? fail(MISSING_TABLE) : dbError(error);
  clearKnowledgeCache();
  return ok("Answer removed.");
}
