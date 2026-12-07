"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { takeFile } from "@/lib/storage";
import { LIBRARY_FILE_TYPES, libraryItemSchema, parseTags } from "@/lib/erp-validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

/** Create or edit a library item (staff). Mentors save drafts or send for approval; admins can publish. */
export async function saveLibraryItem(_: Prev, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("admin", "trainer");
  const parsed = parseForm(libraryItemSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const status = user.role === "admin" ? (v.submit === "pending_approval" ? "published" : v.submit) : (v.submit === "published" ? "pending_approval" : v.submit);
  const supabase = await createClient();
  const { data: existing } = await supabase.from("library_items").select("id, source").eq("id", v.id).maybeSingle();
  const row = {
    title: v.title, description: v.description ?? null, category: v.category, course_id: v.course_id ?? null,
    module_id: v.module_id ?? null, batch_id: v.batch_id ?? null, tags: parseTags(v.tags), status,
  };
  if (existing) {
    const { data, error } = await supabase.from("library_items").update(row).eq("id", v.id).select("id");
    if (error) return dbError(error);
    if (!data?.length) return fail("You cannot change this item.");
    return ok("Saved.");
  }
  let file: { path: string; name: string; size: number; type: string } | null = null;
  if (v.source === "file") {
    const f = await takeFile(supabase, formData, "file", "library-files", v.id, LIBRARY_FILE_TYPES);
    if (!f) return fail("Choose a file.", { file: ["Choose a file"] });
    if ("error" in f) return fail(f.error, { file: [f.error] });
    file = f.file;
  }
  const { error } = await supabase.from("library_items").insert({
    id: v.id, ...row, source: v.source, url: v.source === "link" ? v.url! : null,
    file_path: file?.path ?? null, file_name: file?.name ?? null, file_size: file?.size ?? null, mime_type: file?.type ?? null,
  });
  if (error) return dbError(error);
  return ok(status === "published" ? "Published." : status === "pending_approval" ? "Sent to an admin for approval." : "Saved as a draft.", { id: v.id });
}

/** Upload a new version of a file item. The old file stays in the version history. */
export async function uploadLibraryVersion(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ item_id: z.guid(), note: z.string().max(300).optional() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const f = await takeFile(supabase, formData, "file", "library-files", parsed.data.item_id, LIBRARY_FILE_TYPES);
  if (!f) return fail("Choose a file.", { file: ["Choose a file"] });
  if ("error" in f) return fail(f.error, { file: [f.error] });
  const { data, error } = await supabase.rpc("add_library_version", {
    p_item: parsed.data.item_id, p_path: f.file.path, p_name: f.file.name, p_size: f.file.size, p_mime: f.file.type, p_note: parsed.data.note ?? "",
  });
  if (error) return dbError(error);
  return ok(`Version ${data} uploaded.`);
}

/** Admin: publish, send back with a note, archive or restore. */
export async function reviewLibraryItem(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(z.object({ item_id: z.guid(), decision: z.enum(["published", "draft", "archived"]), note: z.string().max(500).optional() }), formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.decision === "draft" && !v.note) return fail("Write what needs to change.", { note: ["Write what needs to change"] });
  const supabase = await createClient();
  const { error } = await supabase.from("library_items").update({ status: v.decision, review_note: v.note ?? null }).eq("id", v.item_id);
  if (error) return dbError(error);
  return ok(v.decision === "published" ? "Published." : v.decision === "archived" ? "Archived: students no longer see it." : "Sent back to the uploader.");
}

export async function deleteLibraryItem(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "trainer");
  const parsed = parseForm(z.object({ item_id: z.guid() }), formData);
  if (parsed.error) return parsed.error;
  const supabase = await createClient();
  const { data: versions } = await supabase.from("library_item_versions").select("file_path").eq("item_id", parsed.data.item_id);
  const { data, error } = await supabase.from("library_items").delete().eq("id", parsed.data.item_id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return fail("Only drafts nobody has opened can be deleted. Archive it instead.");
  if (versions?.length) await supabase.storage.from("library-files").remove(versions.map((x) => x.file_path));
  return ok("Deleted.", { redirect: "/library" });
}
