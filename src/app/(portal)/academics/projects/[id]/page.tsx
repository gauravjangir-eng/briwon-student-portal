import { notFound } from "next/navigation";
import { Pencil, Plus, Users, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions, batchTrainers } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { createTeam, deleteTeam, reviewProject, setTeamMember } from "@/lib/actions/academics";
import { fileUrl } from "@/lib/storage";
import { formatDate, formatDateTime, humanize, isoToAcademyInput, projectStatus } from "@/lib/utils";
import { ProjectForm } from "../project-form";

export const metadata = { title: "Project" };

export default async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("admin", "trainer");
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("*, batches(code), trainers(full_name)").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: roster }, { data: subs }, batches, mentors, { data: teams }] = await Promise.all([
    supabase.from("enrollments").select("students(id, full_name, student_code)").eq("batch_id", p.batch_id).eq("status", "active"),
    supabase.from("project_submissions").select("*").eq("project_id", id),
    batchOptions(supabase, user),
    batchTrainers(supabase, [p.batch_id]),
    supabase.from("project_teams").select("id, name, project_team_members(student_id)").eq("project_id", id).order("name"),
  ]);
  const { data: history } = await supabase.from("project_submission_history").select("*").in("submission_id", (subs ?? []).map((s) => s.id)).order("recorded_at", { ascending: false });
  const teamOf = new Map((teams ?? []).flatMap((t) => t.project_team_members.map((m) => [m.student_id, t.name] as const)));
  const by = new Map((subs ?? []).map((s) => [s.student_id, s]));
  const students = (roster ?? []).map((r) => r.students!).filter(Boolean).sort((a, b) => a.full_name.localeCompare(b.full_name));
  return (
    <>
      <PageHeader back={{ href: "/academics/projects", label: "Projects" }} title={p.title}
        description={<span className="flex flex-wrap items-center gap-2">{p.batches?.code} · due {formatDateTime(p.deadline)} <Badge tone={p.kind === "capstone" ? "violet" : "blue"}>{p.kind === "capstone" ? "Capstone" : `Mini-project ${p.sequence}`}</Badge>{p.is_team && <Badge tone="gray">Team project</Badge>} · Mentor: {p.trainers?.full_name ?? "batch trainer"}</span>}
        actions={<Dialog wide title="Edit project" trigger={<Button variant="outline"><Pencil /> Edit</Button>}><ProjectForm p={p} batches={batches} mentors={mentors} /></Dialog>} />
      <Card className="mb-6">
        <CardBody className="grid gap-4 text-sm sm:grid-cols-3">
          <div className="sm:col-span-2 space-y-3">
            {p.description && <p className="whitespace-pre-wrap">{p.description}</p>}
            {p.instructions && <div><p className="text-xs font-semibold uppercase text-muted">Submission instructions</p><p className="whitespace-pre-wrap">{p.instructions}</p></div>}
            {!p.description && !p.instructions && <p className="text-muted">No description yet.</p>}
          </div>
          <div className="space-y-1 text-xs text-muted">
            <p>Starts: {p.start_date ? formatDate(p.start_date) : "—"}</p>
            <p>Deadline: {formatDateTime(p.deadline)}</p>
            <p>Maximum marks: {p.max_marks}</p>
          </div>
        </CardBody>
      </Card>
      {p.is_team && (
        <Card className="mb-6">
          <CardHeader title="Teams" description={`${teamOf.size} of ${students.length} students in a team. One member submits for the whole team, and reviews apply to every member.`}
            action={
              <Dialog title="New team" trigger={<Button size="sm"><Plus /> New team</Button>}>
                <ActionForm action={createTeam} resetOnSuccess>
                  <input type="hidden" name="project_id" value={p.id} />
                  <FormField label="Team name" name="name" required><Input id="name" name="name" placeholder="e.g. Team A" /></FormField>
                  <div className="flex justify-end"><SubmitButton>Create team</SubmitButton></div>
                </ActionForm>
              </Dialog>
            } />
          {!teams?.length ? <EmptyState icon={Users} title="No teams yet" description="Create teams, then add students to them." /> : (
            <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((t) => {
                const members = students.filter((st) => t.project_team_members.some((m) => m.student_id === st.id));
                const free = students.filter((st) => !teamOf.has(st.id));
                return (
                  <div key={t.id} className="rounded-xl border border-line p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="font-semibold">{t.name}</p>
                      <ConfirmAction action={deleteTeam} fields={{ id: t.id, project_id: p.id }} label={<X className="size-4" />} variant="ghost" size="icon"
                        title={`Remove ${t.name}?`} description="Members go back to having no team. Submissions already made are kept." confirmVariant="danger" confirmLabel="Remove" />
                    </div>
                    <ul className="space-y-1 text-sm">
                      {!members.length && <li className="text-muted">No members yet</li>}
                      {members.map((st) => (
                        <li key={st.id} className="flex items-center justify-between gap-2">
                          <span>{st.full_name}</span>
                          <ActionForm action={setTeamMember} successToast={false}>
                            <input type="hidden" name="team_id" value={t.id} /><input type="hidden" name="project_id" value={p.id} /><input type="hidden" name="student_id" value={st.id} /><input type="hidden" name="remove" value="1" />
                            <SubmitButton size="icon" variant="ghost" aria-label={`Remove ${st.full_name}`} pendingText=""><X className="size-3.5" /></SubmitButton>
                          </ActionForm>
                        </li>
                      ))}
                    </ul>
                    {free.length > 0 && (
                      <ActionForm action={setTeamMember} className="mt-3 flex gap-2">
                        <input type="hidden" name="team_id" value={t.id} /><input type="hidden" name="project_id" value={p.id} />
                        <Select name="student_id" aria-label="Student" defaultValue=""><option value="" disabled>Add a student</option>{free.map((st) => <option key={st.id} value={st.id}>{st.full_name}</option>)}</Select>
                        <SubmitButton size="sm" variant="outline">Add</SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                );
              })}
            </CardBody>
          )}
        </Card>
      )}
      <Card>
        <CardHeader title="Student submissions" description={`${subs?.length ?? 0} of ${students.length} submitted`} />
        {!students.length ? <EmptyState title="No students" /> : (
          <Table>
            <THead><TR><TH>Student</TH><TH>Submitted</TH><TH>Work</TH><TH>Presentation</TH><TH>Marks</TH><TH>Status</TH><TH className="text-right">Review</TH></TR></THead>
            <TBody>
              {students.map((st) => {
                const s = by.get(st.id);
                return (
                  <TR key={st.id}>
                    <TD><p className="font-medium">{st.full_name}</p><p className="text-xs text-muted">{st.student_code}{p.is_team && ` · ${teamOf.get(st.id) ?? "no team"}`}</p></TD>
                    <TD className="text-xs">{s ? formatDateTime(s.submitted_at) : <span className="text-muted">Not submitted</span>}</TD>
                    <TD className="max-w-48 text-xs">
                      {s?.project_url && <a href={s.project_url} target="_blank" rel="noreferrer noopener" className="block truncate text-brand-600 hover:underline">{s.project_url}</a>}
                      {s?.file_path && <a href={fileUrl("student-files", s.file_path)!} className="text-brand-600 hover:underline">Download file</a>}
                    </TD>
                    <TD>{s ? <StatusBadge status={s.presentation_status} /> : "—"}</TD>
                    <TD>{s?.marks ?? "—"}/{p.max_marks}</TD>
                    <TD><StatusBadge status={projectStatus(p, s)} />{!s && new Date(p.deadline) < new Date() && <Badge tone="red" className="ml-1">Overdue</Badge>}</TD>
                    <TD className="text-right">
                      {s && (
                        <Dialog wide title={`Review · ${st.full_name}`} trigger={<Button size="sm" variant={s.status === "submitted" ? "primary" : "outline"}>Review</Button>}>
                          {s.notes && <p className="mb-4 rounded-xl bg-canvas p-3 text-sm">{s.notes}</p>}
                          <ActionForm action={reviewProject}>
                            <input type="hidden" name="id" value={s.id} />
                            <div className="grid gap-4 sm:grid-cols-2">
                              <FormField label={`Marks (out of ${p.max_marks})`} name="marks"><Input id="marks" name="marks" type="number" min={0} max={p.max_marks} step="0.5" defaultValue={s.marks ?? ""} /></FormField>
                              <FormField label="Decision" name="decision"><Select id="decision" name="decision" defaultValue="approved"><option value="approved">Approve</option><option value="revision_required">Request revision</option><option value="under_review">Under review</option></Select></FormField>
                              <FormField label="Presentation" name="presentation_status">
                                <Select id="presentation_status" name="presentation_status" defaultValue={s.presentation_status}>{["not_required", "pending", "scheduled", "completed"].map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select>
                              </FormField>
                              <FormField label="Presentation date (IST)" name="presentation_at"><Input id="presentation_at" name="presentation_at" type="datetime-local" defaultValue={isoToAcademyInput(s.presentation_at)} /></FormField>
                            </div>
                            <FormField label="Feedback" name="feedback"><Textarea id="feedback" name="feedback" defaultValue={s.feedback ?? ""} /></FormField>
                            <div className="flex justify-end"><SubmitButton>Save review</SubmitButton></div>
                          </ActionForm>
                        </Dialog>
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Submission and review history" description="Every submission, resubmission and review is kept." />
        {!history?.length ? <EmptyState title="Nothing yet" /> : (
          <Table>
            <THead><TR><TH>When</TH><TH>Student</TH><TH>Event</TH><TH>Status</TH><TH>Marks</TH><TH>Feedback</TH></TR></THead>
            <TBody>
              {history.map((h) => (
                <TR key={h.id}>
                  <TD className="whitespace-nowrap text-xs">{formatDateTime(h.recorded_at)}</TD>
                  <TD className="text-sm">{students.find((st) => st.id === h.student_id)?.full_name ?? "Former student"}</TD>
                  <TD className="text-sm">{humanize(h.event)}</TD>
                  <TD><StatusBadge status={h.status} /></TD>
                  <TD>{h.marks ?? "—"}</TD>
                  <TD className="max-w-64 truncate text-xs">{h.feedback ?? "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
