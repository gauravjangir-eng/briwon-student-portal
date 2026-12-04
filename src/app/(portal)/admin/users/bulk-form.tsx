"use client";
import { useState } from "react";
import { Check, Copy, Download, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { bulkAddStudents, type BulkResult } from "@/lib/actions/users";
import { whatsappUrl } from "@/lib/access-message";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";

type BatchOpt = { id: string; code: string; name: string; status: string; courses: { name: string } | null };
type Mode = "credentials" | "invite";

const loginMessage = (r: BulkResult, origin: string) =>
  `Namaste ${r.full_name}, aapka Briwon Academy portal account ban gaya hai.\n\nLogin: ${origin}/login\nUsername: ${r.username ?? r.email}\nPassword: ${r.password}\n${r.code ? `Student ID: ${r.code}\n` : ""}\nPehli baar login karne par apna naya password set karein.`;

/** Bulk add students: paste a list or pick a CSV, choose the batch, and get every login at once. */
export function BulkStudentsForm({ batches }: { batches: BatchOpt[] }) {
  const open = batches.filter((b) => b.status === "active" || b.status === "planned");
  const [mode, setMode] = useState<Mode>("credentials");
  const [text, setText] = useState("");
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  // The portal's public address (NEXT_PUBLIC_SITE_URL), not the address the admin happens to be on.
  const origin = env.siteUrl;

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return toast.error("That file is too big. Use a CSV with up to 50 students.");
    setText((await f.text()).trim());
  };
  const copy = async (i: number, value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(i); setTimeout(() => setCopied(null), 1500); } catch { toast.error("Could not copy."); }
  };
  const downloadCsv = () => {
    const esc = (v: string | null | undefined) => `"${(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Name", "Email", "Phone", "Student ID", "Username", "Temporary password", "Result"].join(","),
      ...(results ?? []).map((r) => [r.full_name, r.email, r.phone, r.code, r.username, r.password, r.message ?? r.status].map(esc).join(","))];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "briwon-student-logins.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  if (results) {
    const made = results.filter((r) => r.status === "created").length;
    return (
      <div className="space-y-4">
        {made > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Passwords are shown <b>only now</b>. Send each one on WhatsApp or download the list before closing. Students set their own password at first sign-in.</p>}
        <div className="max-h-[55vh] overflow-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-xs text-muted"><tr><th className="px-3 py-2">Student</th><th className="px-3 py-2">Login</th><th className="px-3 py-2 text-right">Send</th></tr></thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={`${r.line}-${i}`} className="border-t border-line align-top">
                  <td className="px-3 py-2"><div className="font-medium text-ink">{r.full_name}</div><div className="text-xs text-muted">{r.email}{r.code ? ` · ${r.code}` : ""}</div></td>
                  <td className="px-3 py-2 text-xs">
                    {r.status === "created" ? (
                      <div className="font-mono"><div>{r.username ?? r.email}</div><div className="text-ink">{r.password}</div></div>
                    ) : (
                      <span className={cn(r.status === "error" ? "text-red-600" : "text-muted")}>{r.status === "error" ? `Line ${r.line}: ` : ""}{r.message ?? r.status}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {r.status === "created" && (
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" type="button" onClick={() => copy(i, loginMessage(r, origin))} aria-label="Copy login message">{copied === i ? <Check /> : <Copy />}</Button>
                        <a href={whatsappUrl(r.phone, loginMessage(r, origin))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700"><MessageCircle className="size-3.5" /> WhatsApp</a>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" type="button" onClick={downloadCsv}><Download /> Download list (CSV)</Button>
          <Button type="button" onClick={() => { setResults(null); setText(""); }}>Add more students</Button>
        </div>
      </div>
    );
  }

  return (
    <ActionForm action={bulkAddStudents} onSuccessClose={false} onSuccess={(s) => setResults((s.data?.results as BulkResult[]) ?? [])}>
      <FormField label="Batch" name="batch_id" required>
        <Select id="batch_id" name="batch_id" defaultValue="">
          <option value="" disabled>Choose a batch</option>
          {open.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.courses?.name ?? b.name}</option>)}
        </Select>
      </FormField>
      <FormField label="Students" name="rows" required hint="One student per line: Name, email, phone. Copy the columns straight from Excel or Google Sheets, or pick a CSV file. Up to 50 at a time.">
        <Textarea id="rows" name="rows" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Riya Sharma, riya@gmail.com, 98765 43210\nAman Kumar, aman@gmail.com, 98765 00000"} className="font-mono text-xs" />
      </FormField>
      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-700">
        <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => void readFile(e.target.files?.[0])} />
        Pick a CSV file
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Login</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["credentials", "Create username & password now", "No email needed. You send each login on WhatsApp."], ["invite", "Send invitation emails", "Each student activates from their email."]] as const).map(([v, label, hint]) => (
            <label key={v} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm", mode === v ? "border-brand-600 bg-brand-50" : "border-line hover:bg-slate-50")}>
              <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="sr-only" />
              <span className="block font-semibold text-ink">{label}</span><span className="text-xs text-muted">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end"><SubmitButton pendingText="Adding students…">Add students</SubmitButton></div>
    </ActionForm>
  );
}
