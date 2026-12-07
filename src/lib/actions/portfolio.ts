"use server";
import { z } from "zod";
import { requireRole, requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { portfolioItemSchema, portfolioSchema } from "@/lib/erp-validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

export async function savePortfolio(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(portfolioSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const row = { slug: v.slug, display_name: v.display_name.trim(), headline: v.headline ?? null, about: v.about ?? null, show_skills: v.show_skills, show_certificates: v.show_certificates, show_projects: v.show_projects };
  const { data: existing } = await supabase.from("portfolios").select("status").eq("student_id", user.studentId!).maybeSingle();
  const { data, error } = existing
    ? await supabase.from("portfolios").update(row).eq("student_id", user.studentId!).select("status").single()
    : await supabase.from("portfolios").insert({ student_id: user.studentId!, ...row }).select("status").single();
  if (error) return error.code === "23505" ? fail("That web address is taken. Try another.", { slug: ["Already taken"] }) : dbError(error);
  return ok(existing?.status === "published" && data.status === "pending_review" ? "Saved. Your public page is hidden until an admin checks the change." : "Saved.");
}

export async function savePortfolioItem(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(portfolioItemSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const row = { title: v.title.trim(), description: v.description ?? null, link: v.link ?? null, project_submission_id: v.project_submission_id ?? null, is_visible: v.is_visible };
  const { error } = v.id
    ? await supabase.from("portfolio_items").update(row).eq("id", v.id).eq("student_id", user.studentId!)
    : await supabase.from("portfolio_items").insert({ student_id: user.studentId!, ...row });
  if (error) return error.code === "23503" ? fail("Create your portfolio first.") : dbError(error);
  return ok("Saved.");
}

export async function deletePortfolioItem(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireStudent();
  const parsed = parseForm(z.object({ id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { error } = await supabase.from("portfolio_items").delete().eq("id", parsed.data.id).eq("student_id", user.studentId!);
  if (error) return dbError(error);
  return ok("Removed.");
}

/** The student asks to publish (with consent) or withdraws. Only the student can do this. */
export async function setPortfolioVisibility(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireStudent();
  const parsed = parseForm(z.object({ action: z.enum(["request", "withdraw"]), consent: z.string().optional() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.action === "request" && v.consent !== "on") return fail("Tick the consent box to make your portfolio public.", { consent: ["Required"] });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_portfolio_visibility", { p_action: v.action, p_consent: v.consent === "on" });
  if (error) return dbError(error);
  return ok(v.action === "withdraw" ? "Your portfolio is private again." : data === "published" ? "Your portfolio is public." : "Sent for a quick check by the academy. You will be notified.");
}

export async function reviewPortfolio(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ student_id: z.guid(), decision: z.enum(["approve", "reject", "hide", "unhide"]), note: z.string().max(500).optional() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_portfolio", { p_student: v.student_id, p_decision: v.decision, p_note: v.note ?? "" });
  if (error) return dbError(error);
  return ok({ approve: "Published.", reject: "Sent back to the student.", hide: "Hidden.", unhide: "The student can publish again." }[v.decision]);
}
