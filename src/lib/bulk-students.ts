/** Parses a pasted list or CSV of students: one per line, "Name, email, phone" in any column order. */
export type BulkRow = { line: number; full_name: string; email: string; phone: string };
export type BulkParse = { rows: BulkRow[]; errors: { line: number; text: string; message: string }[] };

export const BULK_MAX = 50;

export function parseStudentList(input: string): BulkParse {
  const rows: BulkRow[] = [];
  const errors: BulkParse["errors"] = [];
  const seen = new Set<string>();
  input.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const text = raw.trim();
    if (!text) return;
    const cells = text.split(/[\t,;]/).map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim()).filter(Boolean);
    // Header row of a spreadsheet export
    if (i === 0 && !text.includes("@") && cells.some((c) => /^e-?mail/i.test(c))) return;
    const email = cells.find((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c))?.toLowerCase();
    const phone = cells.find((c) => c !== email && (c.replace(/\D/g, "").length >= 10) && /^[+\d\s()-]+$/.test(c));
    const name = cells.find((c) => c.toLowerCase() !== email && c !== phone && /[A-Za-zऀ-ॿ]/.test(c));
    if (!email) return errors.push({ line, text, message: "No valid email" });
    if (!name || name.length < 2) return errors.push({ line, text, message: "No name" });
    if (!phone) return errors.push({ line, text, message: "No phone number" });
    if (seen.has(email)) return errors.push({ line, text, message: "Same email is listed twice" });
    seen.add(email);
    rows.push({ line, full_name: name.slice(0, 120), email, phone });
  });
  return { rows, errors };
}
