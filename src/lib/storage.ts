import "server-only";
import type { Supa } from "@/lib/queries";
import { UPLOADED_PREFIX, uploadPath, validateFile, validateFileMeta } from "@/lib/validation";

export type Bucket = "student-files" | "course-files" | "admin-files" | "support-files" | "library-files";
export type StoredFile = { path: string; name: string; size: number; type: string };

/**
 * Validates and uploads a file using the caller's session (storage RLS applies).
 * Returns the storage path, or an error message.
 */
export async function uploadFile(supabase: Supa, bucket: Bucket, folder: string, file: File, allowed?: string[]) {
  const problem = validateFile(file, allowed);
  if (problem) return { error: problem } as const;
  const path = uploadPath(folder, file.name, file.type);
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("[storage]", error);
    return { error: "Upload failed. You may not have permission to upload here." } as const;
  }
  return { path } as const;
}

/**
 * The file for a form field, stored in `folder` of `bucket`.
 *
 * Normally the browser has already uploaded it straight to Storage (see `prepareUploads` in
 * components/ui/client.tsx), so large files never pass through the web server, and the field
 * holds `uploaded:{"path","name"}`. That path is only accepted if it sits directly in the expected
 * folder and the object exists and passes the same size/type rules (read with the caller's
 * session, so Storage policies apply). A plain file (browser without JavaScript) is uploaded here.
 * Returns null when no file was chosen.
 */
export async function takeFile(supabase: Supa, formData: FormData, field: string, bucket: Bucket, folder: string, allowed?: string[]):
  Promise<{ file: StoredFile } | { error: string } | null> {
  const value = formData.get(field);
  if (typeof value === "string" && value.startsWith(UPLOADED_PREFIX)) {
    let ref: { path?: unknown; name?: unknown };
    try { ref = JSON.parse(value.slice(UPLOADED_PREFIX.length)); } catch { return { error: "Upload reference is invalid. Please choose the file again." }; }
    const path = typeof ref.path === "string" ? ref.path : "";
    const name = typeof ref.name === "string" ? ref.name.slice(0, 200) : "file";
    const base = path.slice(folder.length + 1);
    if (!path.startsWith(`${folder}/`) || !base || base.includes("/") || path.includes("..")) {
      return { error: "The uploaded file is in the wrong place. Please choose it again." };
    }
    const { data } = await supabase.storage.from(bucket).list(folder, { search: base, limit: 10 });
    const obj = data?.find((o) => o.name === base);
    const size = Number(obj?.metadata?.size ?? NaN);
    const type = String(obj?.metadata?.mimetype ?? "");
    if (!obj || !Number.isFinite(size)) return { error: "The upload could not be found. Please try again." };
    const problem = validateFileMeta(size, type, allowed);
    if (problem) {
      await supabase.storage.from(bucket).remove([path]); // best effort; Storage policies decide
      return { error: problem };
    }
    return { file: { path, name, size, type } };
  }
  if (value instanceof File && value.size > 0) {
    const up = await uploadFile(supabase, bucket, folder, value, allowed);
    if ("error" in up) return { error: up.error! };
    return { file: { path: up.path, name: value.name.slice(0, 200), size: value.size, type: value.type } };
  }
  return null;
}

export const fileUrl = (bucket: Bucket, path: string | null | undefined) =>
  path ? `/api/files?bucket=${bucket}&path=${encodeURIComponent(path)}` : null;
