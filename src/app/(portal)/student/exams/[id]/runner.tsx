"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardBody } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/client";
import { saveAnswer, submitExam } from "@/lib/actions/exams";
import { secondsLeft } from "@/lib/erp-validation";
import { cn } from "@/lib/utils";

type Q = { id: string; kind: "mcq" | "descriptive"; prompt: string; options: string[] | null; marks: number; multi: boolean; selected: number[] | null; text: string | null };
export type Paper = { attempt_id: string; title: string; deadline_at: string; server_now: string; questions: Q[] };

export function ExamRunner({ paper }: { paper: Paper }) {
  const router = useRouter();
  const loadedAt = useRef(Date.now());
  const [left, setLeft] = useState(() => secondsLeft(paper.deadline_at, paper.server_now, loadedAt.current, Date.now()));
  const [sel, setSel] = useState<Record<string, number[]>>(() => Object.fromEntries(paper.questions.map((q) => [q.id, q.selected ?? []])));
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(paper.questions.map((q) => [q.id, q.text ?? ""])));
  const [status, setStatus] = useState<Record<string, "saving" | "saved" | "error">>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const t = setInterval(() => {
      const s = secondsLeft(paper.deadline_at, paper.server_now, loadedAt.current, Date.now());
      setLeft(s);
      if (s <= 0) { clearInterval(t); toast.info("Time is up. Your saved answers are being submitted."); setTimeout(() => router.refresh(), 20_000); }
    }, 1000);
    return () => clearInterval(t);
  }, [paper.deadline_at, paper.server_now, router]);

  const save = (qid: string, selected: number[] | null, txt: string | null, delay: number) => {
    clearTimeout(timers.current[qid]);
    timers.current[qid] = setTimeout(async () => {
      setStatus((s) => ({ ...s, [qid]: "saving" }));
      const r = await saveAnswer(paper.attempt_id, qid, selected, txt);
      setStatus((s) => ({ ...s, [qid]: r.ok ? "saved" : "error" }));
      if (!r.ok && r.message) toast.error(r.message);
    }, delay);
  };

  const answered = paper.questions.filter((q) => (q.kind === "mcq" ? (sel[q.id]?.length ?? 0) > 0 : (text[q.id] ?? "").trim() !== "")).length;
  const mm = Math.floor(left / 60), ss = left % 60;

  return (
    <>
      <div className={cn("sticky top-16 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-sm", left < 120 ? "border-red-300 bg-red-50" : "border-line bg-white")}>
        <span className="flex items-center gap-2 font-mono text-lg font-bold" aria-live="polite"><Clock className="size-5" />{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</span>
        <span className="text-sm text-muted">{answered} of {paper.questions.length} answered</span>
      </div>
      <div className="space-y-4">
        {paper.questions.map((q, i) => (
          <Card key={q.id}>
            <CardBody>
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span>Question {i + 1} · {q.marks} marks{q.kind === "mcq" && q.multi ? " · choose all that apply" : ""}</span>
                <span className="flex items-center gap-1">{status[q.id] === "saving" ? <><Loader2 className="size-3 animate-spin" />Saving</> : status[q.id] === "saved" ? <><CheckCircle2 className="size-3 text-emerald-600" />Saved</> : status[q.id] === "error" ? <span className="text-red-600">Not saved</span> : null}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap font-medium">{q.prompt}</p>
              {q.kind === "mcq" ? (
                <div className="mt-3 space-y-2">
                  {(q.options ?? []).map((o, idx) => {
                    const checked = sel[q.id]?.includes(idx) ?? false;
                    return (
                      <label key={idx} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm", checked ? "border-brand-400 bg-brand-50" : "border-line")}>
                        <input type={q.multi ? "checkbox" : "radio"} name={`q-${q.id}`} checked={checked} disabled={left <= 0} className="size-4 accent-brand-700"
                          onChange={() => {
                            const next = q.multi ? (checked ? sel[q.id]!.filter((x) => x !== idx) : [...(sel[q.id] ?? []), idx].sort()) : [idx];
                            setSel((s) => ({ ...s, [q.id]: next }));
                            save(q.id, next.length ? next : null, null, 0);
                          }} />
                        {o}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <textarea className="mt-3 min-h-36 w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-400 focus:outline-none" maxLength={10000} disabled={left <= 0}
                  value={text[q.id] ?? ""} aria-label={`Answer to question ${i + 1}`}
                  onChange={(ev) => { const v = ev.target.value; setText((s) => ({ ...s, [q.id]: v })); save(q.id, null, v, 1200); }}
                  onBlur={(ev) => save(q.id, null, ev.target.value, 0)} />
              )}
            </CardBody>
          </Card>
        ))}
      </div>
      <Card className="mt-6">
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Check your answers, then submit. You cannot change them after submitting.</p>
          <ConfirmAction action={submitExam} fields={{ attempt_id: paper.attempt_id }} size="md" variant="primary" label="Submit exam" confirmLabel="Submit"
            title="Submit your exam?" description={answered < paper.questions.length ? `${paper.questions.length - answered} question(s) are not answered.` : "All questions are answered."} />
        </CardBody>
      </Card>
    </>
  );
}
