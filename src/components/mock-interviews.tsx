import { Mic, Plus } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveMockInterview } from "@/lib/actions/outcomes";
import { MOCK_INTERVIEW_KINDS } from "@/lib/validation";
import { formatDate, humanize, todayInAcademy } from "@/lib/utils";

export type MockInterview = {
  id: string; student_id: string; held_on: string; kind: string; score: number | null; feedback: string;
  strengths: string | null; improvements: string | null; students?: { full_name: string } | null;
};

function MockInterviewForm({ students, m }: { students: { id: string; full_name: string }[]; m?: MockInterview }) {
  return (
    <ActionForm action={saveMockInterview} resetOnSuccess={!m}>
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Student" name="student_id" required>
          <Select id="student_id" name="student_id" defaultValue={m?.student_id ?? ""} disabled={!!m}><option value="" disabled>Select</option>{students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select>
          {m && <input type="hidden" name="student_id" value={m.student_id} />}
        </FormField>
        <FormField label="Date" name="held_on" required><Input id="held_on" name="held_on" type="date" defaultValue={m?.held_on ?? todayInAcademy()} /></FormField>
        <FormField label="Type" name="kind"><Select id="kind" name="kind" defaultValue={m?.kind ?? "technical"}>{MOCK_INTERVIEW_KINDS.map((k) => <option key={k} value={k}>{k === "hr" ? "HR" : humanize(k)}</option>)}</Select></FormField>
        <FormField label="Score (0–10)" name="score"><Input id="score" name="score" type="number" min={0} max={10} defaultValue={m?.score ?? ""} /></FormField>
      </div>
      <FormField label="Feedback" name="feedback" required><Textarea id="feedback" name="feedback" defaultValue={m?.feedback ?? ""} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Strengths" name="strengths"><Textarea id="strengths" name="strengths" defaultValue={m?.strengths ?? ""} className="min-h-16" /></FormField>
        <FormField label="To improve" name="improvements"><Textarea id="improvements" name="improvements" defaultValue={m?.improvements ?? ""} className="min-h-16" /></FormField>
      </div>
      <div className="flex justify-end"><SubmitButton>{m ? "Save" : "Record mock interview"}</SubmitButton></div>
    </ActionForm>
  );
}

/** Mock interview records. With `students`, staff can add and edit; without, it is read-only (student view). */
export function MockInterviews({ items, students, showStudent = true }: { items: MockInterview[]; students?: { id: string; full_name: string }[]; showStudent?: boolean }) {
  return (
    <Card>
      <CardHeader title="Mock interviews" description="Practice interviews with feedback, to prepare for real ones."
        action={students && <Dialog wide title="Record a mock interview" trigger={<Button size="sm"><Plus /> Mock interview</Button>}><MockInterviewForm students={students} /></Dialog>} />
      {!items.length ? <EmptyState icon={Mic} title="No mock interviews yet" /> : (
        <ul className="divide-y divide-line">
          {items.map((m) => (
            <li key={m.id} className="px-5 py-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{showStudent && m.students?.full_name ? `${m.students.full_name} · ` : ""}{m.kind === "hr" ? "HR" : humanize(m.kind)} interview <span className="font-normal text-muted">· {formatDate(m.held_on)}</span></p>
                <div className="flex items-center gap-2">
                  {m.score != null && <Badge tone={m.score >= 7 ? "green" : m.score >= 5 ? "amber" : "red"}>{m.score}/10</Badge>}
                  {students && <Dialog wide title="Edit mock interview" trigger={<Button size="sm" variant="ghost">Edit</Button>}><MockInterviewForm students={students} m={m} /></Dialog>}
                </div>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{m.feedback}</p>
              {(m.strengths || m.improvements) && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {m.strengths && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900"><span className="font-semibold">Strengths: </span>{m.strengths}</p>}
                  {m.improvements && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900"><span className="font-semibold">To improve: </span>{m.improvements}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
