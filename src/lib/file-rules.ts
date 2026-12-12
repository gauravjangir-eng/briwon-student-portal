/** File upload rules, kept free of zod so browser code can use them without loading the validation library. */

export const FILE_RULES = {
  maxBytes: 10 * 1024 * 1024,
  types: {
    "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/zip": "zip",
    "application/x-zip-compressed": "zip", "text/plain": "txt", "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  } as Record<string, string>,
};

export function validateFile(file: File | null | undefined, allowed?: string[]): string | null {
  if (!file || file.size === 0) return null;
  return validateFileMeta(file.size, file.type, allowed);
}

/** Same rules for a file described only by its size and type (e.g. one already in Storage). */
export function validateFileMeta(size: number, type: string, allowed?: string[]): string | null {
  if (size > FILE_RULES.maxBytes) return "File is larger than 10 MB";
  const ext = FILE_RULES.types[type];
  if (!ext || (allowed && !allowed.includes(ext))) return `This file type is not allowed${allowed ? ` (use ${allowed.join(", ")})` : ""}`;
  return null;
}

/** Storage path for a new upload in `folder` (the first folder is the owner, which Storage policies check). */
export function uploadPath(folder: string, fileName: string, type: string) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${folder}/${Date.now()}-${rand}-${safeFileName(fileName)}.${FILE_RULES.types[type]}`;
}

/** Marks a form field whose file the browser already uploaded to Storage: `uploaded:{"path","name"}`. */
export const UPLOADED_PREFIX = "uploaded:";

export function safeFileName(name: string) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 60) || "file";
  return base;
}

