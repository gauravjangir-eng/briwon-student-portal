import Link from "next/link";
import { Check, MessageCircle, NotebookPen, Phone, Users, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Textarea } from "@/components/ui/input";
import { reviewLeave } from "@/lib/actions/academics";
import { addFollowup, closeFollowup } from "@/lib/actions/student-report";
import { whatsappUrl } from "@/lib/access-message";
import { TODAY_LABEL, leaveDaysLeft, parentMessage, studentMessage, type ReportRow, type TodayStatus } from "@/lib/student-report-rules";
import type { ReportEntry } from "@/lib/student-report";
import { cn, formatDate, formatTime } from "@/lib/utils";

const TODAY_TONE: Record<TodayStatus, "green" | "amber" | "red" | "violet" | "blue" | "gray"> = {
  present: "green", late: "amber", absent: "red", leave: "violet", not_marked: "blue", upcoming: "gray", no_class: "gray",
};

export function TodayBadge({ status }: { status: TodayStatus }) {
  return <Badge tone={TODAY_TONE[status]}>{TODAY_LABEL[status]}</Badge>;
}

const linkBtn = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink hover:border-brand-200 hover:bg-brand-50 sm:h-8";

/** WhatsApp (message already written), call, and the parent's WhatsApp when a number is saved. */
export function ContactButtons({ entry, compact }: { entry: ReportEntry; compact?: boolean }) {
  const r = entry.row;
  const parentText = parentMessage(r, entry.reasons);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <a href={whatsappUrl(r.phone, studentMessage(r, entry.reasons))} target="_blank" rel="noopener noreferrer" className={cn(linkBtn, "border-emerald-200 text-emerald-800 hover:bg-emerald-50")}
        aria-label={`WhatsApp ${r.full_name}`}>
        <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
      </a>
      {r.phone && <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className={linkBtn} aria-label={`Call ${r.full_name}`}><Phone className="size-3.5" aria-hidden />{compact ? "" : " Call"}</a>}
      {parentText && (
        <a href={whatsappUrl(r.guardian_phone, parentText)} target="_blank" rel="noopener noreferrer" className={linkBtn} aria-label={`WhatsApp the parent of ${r.full_name}`}>
          <Users className="size-3.5" aria-hidden /> Parent
        </a>
      )}
    </div>
  );
}

export function LeaveButtons({ id, name }: { id: string; name: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <ConfirmAction action={reviewLeave} fields={{ id, status: "approved" }} label={<><Check className="size-4" /> Approve</>} variant="success"
        title={`Approve ${name}'s leave?`} description="Their classes in these dates are marked as leave (excused) and they get a notification." confirmLabel="Approve" />
      <ConfirmAction action={reviewLeave} fields={{ id, status: "rejected" }} label={<><X className="size-4" /> Reject</>} variant="outline"
        title={`Reject ${name}'s leave?`} confirmVariant="danger" confirmLabel="Reject" />
    </div>
  );
}

export type FollowupNote = { id: string; note: string; follow_up_on: string | null; status: string; created_at: string; by: string | null };

/** Notes history for one student, plus a form to add the next note (and, if needed, a date to check again). */
export function FollowupDialog({ row, notes, today }: { row: ReportRow; notes: FollowupNote[]; today: string }) {
  return (
    <Dialog trigger={<Button variant="outline" size="sm" type="button"><NotebookPen /> Notes{notes.length ? ` (${notes.length})` : ""}</Button>}
      title={`Follow-up: ${row.full_name}`} description="Write what happened (call, message, parent meeting). Add a date if you need to check again: you get a reminder that morning.">
      <ActionForm action={addFollowup} resetOnSuccess>
        <input type="hidden" name="student_id" value={row.student_id} />
        {row.followup_id && <input type="hidden" name="close_id" value={row.followup_id} />}
        <FormField label="Note" name="note" required>
          <Textarea id="note" name="note" rows={3} required minLength={2} maxLength={1000} placeholder="e.g. Called the parent, he is unwell, back on Monday" />
        </FormField>
        <FormField label="Check again on (optional)" name="follow_up_on" hint={row.followup_id ? "Saving a new note closes the open follow-up." : undefined}>
          <Input id="follow_up_on" name="follow_up_on" type="date" min={today} />
        </FormField>
        <div className="flex justify-end"><SubmitButton pendingText="Saving…">Save note</SubmitButton></div>
      </ActionForm>
      {notes.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Earlier notes</p>
          <ul className="max-h-64 space-y-2 overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id} className="rounded-lg bg-canvas px-3 py-2 text-sm">
                <p className="whitespace-pre-wrap text-ink">{n.note}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {formatDate(n.created_at)}{n.by ? ` · ${n.by}` : ""}
                  {n.follow_up_on && <span>· check on {formatDate(n.follow_up_on)}</span>}
                  {n.status === "open" ? <Badge tone="amber">Open</Badge> : <Badge tone="gray">Done</Badge>}
                </p>
                {n.status === "open" && (
                  <ActionForm action={closeFollowup} className="mt-1.5">
                    <input type="hidden" name="id" value={n.id} />
                    <SubmitButton size="sm" variant="ghost" pendingText="Closing…"><Check /> Mark done</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

/** One student: who, today's status, why they need attention, the next step and the buttons to act. */
export function StudentReportCard({ entry, notes, today, showLeave = true }: { entry: ReportEntry; notes: FollowupNote[]; today: string; showLeave?: boolean }) {
  const r = entry.row;
  return (
    <li className="rounded-2xl border border-line bg-white p-4 shadow-card" data-testid="report-card">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/students/${r.student_id}`} className="truncate font-semibold text-ink hover:text-brand-700 hover:underline">{r.full_name}</Link>
            <TodayBadge status={r.today_status} />
          </div>
          <p className="mt-0.5 text-xs text-muted">
            <span className="font-mono">{r.student_code}</span>{r.batch_codes ? ` · ${r.batch_codes}` : ""}
            {r.today_starts_at && r.today_status !== "no_class" ? ` · class ${formatTime(r.today_starts_at)}` : ""}
          </p>
          {r.leave_until && (
            <p className="mt-1 text-xs font-medium text-violet-700">
              On leave until {formatDate(r.leave_until)} ({leaveDaysLeft(today, r.leave_until)} day{leaveDaysLeft(today, r.leave_until) === 1 ? "" : "s"} left){r.leave_reason ? ` · ${r.leave_reason}` : ""}
            </p>
          )}
          {!r.leave_until && r.next_leave_from && <p className="mt-1 text-xs text-violet-700">Leave from {formatDate(r.next_leave_from)} to {formatDate(r.next_leave_to)}</p>}
          {entry.reasons.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.reasons.map((x) => <Badge key={x.key} tone={x.tone}>{x.label}</Badge>)}
            </div>
          )}
        </div>
        <dl className="grid grid-cols-4 gap-x-4 gap-y-1 text-xs sm:basis-auto">
          <Metric label="Attendance" value={r.rate_30 == null ? "—" : `${r.rate_30}%`} warn={entry.reasons.some((x) => x.key === "low_attendance")} />
          <Metric label="Last present" value={r.last_present ? formatDate(r.last_present, { day: "numeric", month: "short" }) : "—"} />
          <Metric label="Leave (month)" value={`${r.leave_days_month}d`} />
          <Metric label="Points" value={String(r.points)} />
        </dl>
      </div>

      {showLeave && r.pending_leave_id && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-violet-50 px-3 py-2.5 text-sm">
          <p className="min-w-0 flex-1 text-violet-900">
            <b>Leave asked:</b> {formatDate(r.pending_leave_from)} to {formatDate(r.pending_leave_to)}{r.pending_leave_reason ? ` · “${r.pending_leave_reason}”` : ""}
          </p>
          <LeaveButtons id={r.pending_leave_id} name={r.full_name} />
        </div>
      )}

      {r.followup_id && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <b>Follow-up{r.followup_on ? ` on ${formatDate(r.followup_on)}` : ""}:</b> {r.followup_note}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <p className="min-w-0 flex-1 basis-52 text-sm">
          {entry.next ? <><span className="font-semibold text-brand-700">Next step:</span> {entry.next}</> : <span className="text-muted">Nothing needed right now.</span>}
        </p>
        <ContactButtons entry={entry} />
        <FollowupDialog row={r} notes={notes} today={today} />
      </div>
    </li>
  );
}

function Metric({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-muted">{label}</dt>
      <dd className={cn("font-semibold tabular-nums text-ink", warn && "text-red-700")}>{value}</dd>
    </div>
  );
}
