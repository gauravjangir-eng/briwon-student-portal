import { CheckCircle2, Library, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveQuestion, setQuestionStatus } from "@/lib/actions/exams";
import { cn } from "@/lib/utils";

export const metadata = { title: "Question bank" };
type SP = { course?: string; kind?: string; status?: string };

export default async function BankPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireRole("admin", "trainer");
  const sp = await searchParams;
  const supabase = await createClient();
  const batches = await batchOptions(supabase, user);
  const courses = [...new Map(batches.map((b) => [b.course_id, { id: b.course_id, name: b.courses?.name ?? b.code }])).values()];
  const courseId = sp.course && courses.some((c) => c.id === sp.course) ? sp.course : courses[0]?.id;
  let q = supabase.from("exam_questions_bank").select("id, kind, prompt, options, correct_options, marks, status, explanation, modules(title)").order("created_at", { ascending: false }).limit(300);
  q = q.eq("course_id", courseId ?? "00000000-0000-0000-0000-000000000000");
  if (sp.kind === "mcq" || sp.kind === "descriptive") q = q.eq("kind", sp.kind);
  if (sp.status) q = q.eq("status", sp.status); else q = q.neq("status", "retired");
  const [{ data: questions }, { data: modules }] = await Promise.all([
    q, supabase.from("modules").select("id, title").eq("course_id", courseId ?? "00000000-0000-0000-0000-000000000000").order("position"),
  ]);
  return (
    <>
      <PageHeader back={{ href: "/academics/exams", label: "Online exams" }} title="Question bank" description="Questions are written by the academy's mentors. Only approved questions can go into an exam; students never see this bank or the answers."
        actions={courseId && (
          <Dialog wide title="Add question" trigger={<Button><Plus /> Add question</Button>}>
            <ActionForm action={saveQuestion} resetOnSuccess>
              <input type="hidden" name="course_id" value={courseId} />
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Type" name="kind" required><Select id="kind" name="kind" defaultValue="mcq"><option value="mcq">Multiple choice (MCQ)</option><option value="descriptive">Written (descriptive)</option></Select></FormField>
                <FormField label="Module" name="module_id"><Select id="module_id" name="module_id" defaultValue=""><option value="">Whole course</option>{(modules ?? []).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select></FormField>
                <FormField label="Marks" name="marks" required><Input id="marks" name="marks" type="number" min={0.5} max={100} step={0.5} defaultValue={1} /></FormField>
              </div>
              <FormField label="Question" name="prompt" required><Textarea id="prompt" name="prompt" maxLength={4000} /></FormField>
              <FormField label="Options (MCQ only)" name="options" hint="One option per line, 2 to 8."><Textarea id="options" name="options" className="min-h-28" placeholder={"Option 1\nOption 2\nOption 3"} /></FormField>
              <FormField label="Correct option number(s) (MCQ only)" name="correct" hint="e.g. 2, or 1,3 when more than one is correct. A student must pick exactly these to get the marks."><Input id="correct" name="correct" maxLength={40} /></FormField>
              <FormField label="Explanation (shown with results)" name="explanation"><Textarea id="explanation" name="explanation" maxLength={2000} /></FormField>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="approve" className="size-4 accent-brand-700" /> Approve now (otherwise saved as a draft)</label>
              <div className="flex justify-end"><SubmitButton>Save question</SubmitButton></div>
            </ActionForm>
          </Dialog>
        )} />
      <Card className="mb-4">
        <FilterBar values={{ ...sp, course: courseId }} placeholder="(filters)" filters={[
          { name: "course", label: "Course", options: courses.map((c) => ({ value: c.id, label: c.name })) },
          { name: "kind", label: "Type", options: [{ value: "mcq", label: "MCQ" }, { value: "descriptive", label: "Written" }] },
          { name: "status", label: "Status", options: ["draft", "approved", "retired"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })) },
        ]} />
      </Card>
      {!questions?.length ? <Card><EmptyState icon={Library} title="No questions" description={courseId ? "Add the first question for this course." : "You are not assigned to any batch yet."} /></Card> : (
        <div className="space-y-3">
          {questions.map((q, i) => (
            <Card key={q.id}>
              <CardBody>
                <div className="flex flex-wrap items-center gap-2 text-xs"><Badge tone={q.kind === "mcq" ? "blue" : "violet"}>{q.kind === "mcq" ? "MCQ" : "Written"}</Badge><StatusBadge status={q.status} /><span className="text-muted">{q.marks} marks · {q.modules?.title ?? "Whole course"}</span></div>
                <p className="mt-2 whitespace-pre-wrap text-sm font-medium">{i + 1}. {q.prompt}</p>
                {Array.isArray(q.options) && (
                  <ol className="mt-2 space-y-1 text-sm">
                    {(q.options as string[]).map((o, idx) => (
                      <li key={idx} className={cn("flex items-center gap-2", q.correct_options?.includes(idx) && "font-semibold text-emerald-700")}>{idx + 1}. {o}{q.correct_options?.includes(idx) && <CheckCircle2 className="size-4" aria-label="Correct" />}</li>
                    ))}
                  </ol>
                )}
                {q.explanation && <p className="mt-2 text-xs text-muted">Explanation: {q.explanation}</p>}
                <div className="mt-3 flex gap-2">
                  {q.status !== "approved" && <ConfirmAction action={setQuestionStatus} fields={{ id: q.id, status: "approved" }} label="Approve" title="Approve this question?" description="Approved questions can be added to exams." />}
                  {q.status !== "retired" && <ConfirmAction action={setQuestionStatus} fields={{ id: q.id, status: "retired" }} variant="ghost" label="Retire" title="Retire this question?" description="It stays in past exams but cannot be added to new ones." />}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
