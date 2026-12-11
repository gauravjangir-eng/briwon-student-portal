import { notFound } from "next/navigation";
import { Lock, Paperclip } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fileUrl } from "@/lib/storage";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ActionForm, ConfirmAction, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { closeOrReopenMyTicket, replyToTicket, updateTicket } from "@/lib/actions/support";
import { TICKET_PRIORITIES, TICKET_STATUSES, TICKET_STATUS_LABELS } from "@/lib/erp-validation";
import { cn, formatDateTime, humanize } from "@/lib/utils";
import { PRIORITY_TONE, STATUS_TONE } from "../tones";

export const metadata = { title: "Support ticket" };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: t } = await supabase.from("support_tickets").select("*, students(student_code)").eq("id", id).maybeSingle();
  if (!t) notFound();
  const isRequester = t.requester_id === user.id;
  const { data: canHandle } = user.role === "student" ? { data: false } : await supabase.rpc("staff_can_see_ticket", { p_ticket: id });
  const [{ data: messages }, { data: events }, { data: staffList }] = await Promise.all([
    supabase.from("support_ticket_messages").select("id, body, is_internal, attachment_path, attachment_name, created_at, author_id, author_name, author_role").eq("ticket_id", id).order("created_at"),
    supabase.from("support_ticket_events").select("id, event, from_value, to_value, created_at").eq("ticket_id", id).order("created_at", { ascending: false }).limit(50),
    user.role === "admin" ? supabase.from("profiles").select("id, full_name, role").in("role", ["admin", "trainer"]).eq("is_active", true).order("full_name") : Promise.resolve({ data: [] as { id: string; full_name: string; role: string }[] }),
  ]);
  const names = new Map((staffList ?? []).map((p) => [p.id, p.full_name]));
  const statusLabel = TICKET_STATUS_LABELS[t.status as keyof typeof TICKET_STATUS_LABELS] ?? t.status;

  return (
    <>
      <PageHeader back={{ href: "/support", label: "Support" }} title={`${t.ticket_no} · ${t.subject}`}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[t.status]}>{statusLabel}</Badge><Badge tone={PRIORITY_TONE[t.priority]}>{humanize(t.priority)} priority</Badge>{humanize(t.category)} · opened {formatDateTime(t.created_at)}</span>}
        actions={isRequester && (t.status === "resolved" || t.status === "closed"
          ? <ConfirmAction action={closeOrReopenMyTicket} fields={{ ticket_id: t.id, status: "open" }} size="md" label="Reopen ticket" title="Reopen this ticket?" />
          : <ConfirmAction action={closeOrReopenMyTicket} fields={{ ticket_id: t.id, status: "closed" }} size="md" variant="ghost" label="Close ticket" title="Close this ticket?" description="Close it if your problem is solved. You can reopen it later." />)} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardBody>
              <p className="text-xs text-muted">{t.requester_name}{t.students?.student_code ? ` · ${t.students.student_code}` : ""} · {formatDateTime(t.created_at)}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{t.description}</p>
            </CardBody>
          </Card>
          {t.resolution_note && <InfoNote>Resolution: {t.resolution_note}</InfoNote>}
          <Card>
            <CardHeader title="Conversation" />
            {!messages?.length ? <EmptyState title="No replies yet" description="Staff will reply here." /> : (
              <ul className="divide-y divide-line">
                {messages.map((m) => (
                  <li key={m.id} className={cn("px-5 py-4", m.is_internal && "bg-amber-50")}>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <b className="text-ink">{m.author_id === user.id ? "You" : m.author_name}</b>{m.author_role !== "student" && <Badge tone="blue">{m.author_role === "trainer" ? "Mentor" : "Staff"}</Badge>}
                      {m.is_internal && <Badge tone="amber"><Lock className="size-3" /> Staff-only note</Badge>} {formatDateTime(m.created_at)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
                    {m.attachment_path && <a href={fileUrl("support-files", m.attachment_path)!} className="mt-2 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline" target="_blank" rel="noopener noreferrer"><Paperclip className="size-4" />{m.attachment_name ?? "Attachment"}</a>}
                  </li>
                ))}
              </ul>
            )}
            {t.status !== "closed" ? (
              <div className="border-t border-line p-5">
                <ActionForm action={replyToTicket} resetOnSuccess onSuccessClose={false}>
                  <input type="hidden" name="ticket_id" value={t.id} />
                  <FormField label="Reply" name="body" required><Textarea id="body" name="body" className="min-h-24" maxLength={5000} /></FormField>
                  <FormField label="Attachment (optional)" name="attachment" hint="PDF, image or text, up to 10 MB."><Input id="attachment" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" className="py-1.5" data-bucket="support-files" data-folder="{ticket_id}" data-allowed="pdf,png,jpg,webp,txt" /></FormField>
                  {canHandle && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_internal" className="size-4 accent-brand-700" /> Staff-only note (the student does not see it)</label>}
                  <div className="flex justify-end"><SubmitButton>Send</SubmitButton></div>
                </ActionForm>
              </div>
            ) : <p className="border-t border-line p-5 text-sm text-muted">This ticket is closed.{isRequester ? " Reopen it to reply." : ""}</p>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <DescriptionList cols={1} items={[
                ["Status", statusLabel], ["Assigned to", t.assigned_name ?? "Not assigned yet"],
                ["Resolved", t.resolved_at ? formatDateTime(t.resolved_at) : "—"], ["Closed", t.closed_at ? formatDateTime(t.closed_at) : "—"],
              ]} />
            </CardBody>
          </Card>
          {canHandle && (
            <Card>
              <CardHeader title="Handle ticket" description="Changes are recorded in the history and the requester is notified of status changes." />
              <CardBody>
                <ActionForm action={updateTicket} onSuccessClose={false}>
                  <input type="hidden" name="ticket_id" value={t.id} />
                  <FormField label="Status" name="status"><Select id="status" name="status" defaultValue={t.status}>{TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>)}</Select></FormField>
                  <FormField label="Priority" name="priority"><Select id="priority" name="priority" defaultValue={t.priority}>{TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></FormField>
                  {user.role === "admin" && (
                    <FormField label="Assigned to" name="assigned_to">
                      <Select id="assigned_to" name="assigned_to" defaultValue={t.assigned_to ?? "none"}><option value="none">Not assigned</option>{(staffList ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.role === "trainer" ? "Mentor" : "Admin"})</option>)}</Select>
                    </FormField>
                  )}
                  <FormField label="Resolution note" name="resolution_note" hint="Required to mark resolved; shown to the requester."><Textarea id="resolution_note" name="resolution_note" defaultValue={t.resolution_note ?? ""} maxLength={2000} /></FormField>
                  <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
                </ActionForm>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="History" />
            {!events?.length ? <EmptyState title="No history" /> : (
              <ul className="divide-y divide-line text-sm">
                {events.map((e) => (
                  <li key={e.id} className="px-5 py-2.5">
                    <span className="font-medium">{humanize(e.event)}</span>
                    {e.event === "status" && <> · {humanize(e.from_value)} → {humanize(e.to_value)}</>}
                    {e.event === "priority" && <> · {humanize(e.from_value)} → {humanize(e.to_value)}</>}
                    {e.event === "assigned" && <> · {names.get(e.to_value ?? "") ?? "staff member"}</>}
                    <span className="block text-xs text-muted">{formatDateTime(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
