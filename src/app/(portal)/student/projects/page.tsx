import { FolderKanban } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Textarea } from "@/components/ui/input";
import { submitProject } from "@/lib/actions/student";
import { fileUrl } from "@/lib/storage";
import { formatDate, formatDateTime, humanize, projectStatus } from "@/lib/utils";

export const metadata = { title: "My projects" };

export default async function MyProjects() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const en = await currentEnrollment(supabase, user.studentId);
  if (!en) return <><PageHeader title="Projects" /><Card><EmptyState title="No active enrollment" /></Card></>;
  const [{ data: projects }, { data: subs }, { data: settings }] = await Promise.all([
    supabase.from("projects").select("*, trainers(full_name)").eq("batch_id", en.batch_id).order("kind", { ascending: false }).order("sequence"),
    supabase.from("project_submissions").select("*").eq("student_id", user.studentId),
    supabase.from("academy_settings").select("required_mini_projects").eq("id", 1).maybeSingle(),
  ]);
  const by = new Map((subs ?? []).map((s) => [s.project_id, s]));
  const { data: history } = await supabase.from("project_submission_history").select("id, submission_id, event, status, marks, recorded_at").in("submission_id", (subs ?? []).map((s) => s.id)).order("recorded_at", { ascending: false });
  const teams = new Map(await Promise.all((projects ?? []).filter((p) => p.is_team).map(async (p) => {
    const { data } = await supabase.rpc("my_project_team", { p_project: p.id });
    return [p.id, data ?? []] as const;
  })));
  const minisDone = (projects ?? []).filter((p) => p.kind === "mini" && by.get(p.id)?.status === "approved").length;
  // Same count the certificate uses: the academy's required number, or more if the batch has more.
  const minisNeeded = Math.max(settings?.required_mini_projects ?? 4, (projects ?? []).filter((p) => p.kind === "mini").length);
  return (
    <>
      <PageHeader title="My projects" description={`${minisDone} of ${minisNeeded} mini-projects approved · capstone ${(projects ?? []).some((p) => p.kind === "capstone" && by.has(p.id)) ? "submitted" : "pending"}`} />
      {!projects?.length ? <Card><EmptyState icon={FolderKanban} title="No projects assigned yet" /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const s = by.get(p.id);
            const team = teams.get(p.id);
            const canSubmit = (!p.is_team || !!team?.length) && (!s || s.status === "revision_required" || s.status === "submitted");
            return (
              <Card key={p.id}>
                <CardHeader title={p.title} description={`${p.start_date ? `Starts ${formatDate(p.start_date)} · ` : ""}Due ${formatDateTime(p.deadline)}`} action={<Badge tone={p.kind === "capstone" ? "violet" : "blue"}>{p.kind === "capstone" ? "Capstone" : `Mini ${p.sequence}`}</Badge>} />
                <CardBody className="space-y-3 text-sm">
                  {p.description && <p className="whitespace-pre-wrap">{p.description}</p>}
                  {p.instructions && <div><p className="text-xs font-semibold uppercase text-muted">How to submit</p><p className="whitespace-pre-wrap text-muted">{p.instructions}</p></div>}
                  <p className="text-xs text-muted">Mentor: {p.trainers?.full_name ?? "your batch trainer"}</p>
                  {p.is_team && (team?.length
                    ? <p className="text-xs"><span className="font-semibold">{team[0]!.team_name}:</span> {team.map((m) => m.is_me ? `${m.full_name} (you)` : m.full_name).join(", ")}. Any member can submit for the team.</p>
                    : <p className="text-xs text-amber-700">Team project. Your trainer has not added you to a team yet.</p>)}
                  {s ? (
                    <div className="space-y-1 rounded-xl bg-canvas p-3">
                      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={s.status} /><span className="text-xs">Presentation: {humanize(s.presentation_status)}</span>{s.marks != null && <Badge tone="blue">{s.marks}/{p.max_marks}</Badge>}</div>
                      {s.project_url && <a href={s.project_url} target="_blank" rel="noreferrer noopener" className="block truncate text-brand-600 hover:underline">{s.project_url}</a>}
                      {s.file_path && <a href={fileUrl("student-files", s.file_path)!} className="text-brand-600 hover:underline">Submitted file</a>}
                      {s.feedback && <p className="text-xs">Feedback: {s.feedback}</p>}
                      {s.presentation_at && <p className="text-xs text-muted">Presentation {formatDateTime(s.presentation_at)}</p>}
                    </div>
                  ) : <div className="flex items-center gap-2"><StatusBadge status={projectStatus(p)} />{new Date(p.deadline) < new Date() && <Badge tone="red">Overdue</Badge>}</div>}
                  {s && (history ?? []).some((h) => h.submission_id === s.id) && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted">History</summary>
                      <ul className="mt-1 space-y-0.5">
                        {(history ?? []).filter((h) => h.submission_id === s.id).map((h) => (
                          <li key={h.id}>{formatDateTime(h.recorded_at)} · {humanize(h.event)} · {humanize(h.status)}{h.marks != null && ` · ${h.marks}/${p.max_marks}`}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {canSubmit && (
                    <Dialog title={`Submit · ${p.title}`} trigger={<Button size="sm" variant={s ? "outline" : "primary"}>{s ? "Resubmit" : "Submit project"}</Button>}>
                      <ActionForm action={submitProject}>
                        <input type="hidden" name="project_id" value={p.id} />
                        <FormField label="Project link (repository or live demo)" name="project_url"><Input id="project_url" name="project_url" type="url" placeholder="https://" defaultValue={s?.project_url ?? ""} /></FormField>
                        <FormField label="File (optional)" name="file" hint="ZIP, PDF or slides up to 10 MB"><Input id="file" name="file" type="file" className="py-1.5" data-bucket="student-files" data-folder={`${user.studentId}/projects/${p.id}`} /></FormField>
                        <FormField label="Notes for your trainer" name="notes"><Textarea id="notes" name="notes" defaultValue={s?.notes ?? ""} /></FormField>
                        <div className="flex justify-end"><SubmitButton>Submit</SubmitButton></div>
                      </ActionForm>
                    </Dialog>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
