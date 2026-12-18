"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { PANEL_VIEW_COOKIE, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, parseForm, type ActionResult } from "./result";

/** Admin opens the student or mentor panel as that person sees it (read-only preview). */
export async function startPanelView(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ kind: z.enum(["student", "trainer"]), id: z.guid("Choose who to view as") }), formData);
  if (parsed.error) return parsed.error;
  const { kind, id } = parsed.data;
  const supabase = await createClient();
  const { data } = kind === "student"
    ? await supabase.from("students").select("id").eq("id", id).maybeSingle()
    : await supabase.from("trainers").select("id").eq("id", id).maybeSingle();
  if (!data) return fail(kind === "student" ? "Student not found." : "Mentor not found.");
  (await cookies()).set(PANEL_VIEW_COOKIE, `${kind}:${id}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 4 });
  await supabase.rpc("log_action", { p_action: "panel_view", p_entity: kind, p_entity_id: id, p_details: {} });
  redirect(kind === "student" ? "/student" : "/trainer");
}

/**
 * Leave the preview. "Return to admin panel" goes to the admin dashboard; "Switch" goes to the
 * picker to open someone else's panel.
 */
export async function stopPanelView(formData?: FormData): Promise<void> {
  (await cookies()).delete(PANEL_VIEW_COOKIE);
  redirect(formData?.get("to") === "switch" ? "/admin/panels" : "/admin");
}
