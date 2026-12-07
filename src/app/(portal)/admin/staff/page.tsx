import Link from "next/link";
import { CalendarOff, Plus, UsersRound } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction, Dialog } from "@/components/ui/client";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { decideLeave } from "@/lib/actions/staff";
import { cn, formatDate, formatDateTime, humanize } from "@/lib/utils";
import { LeaveForm } from "./leave-form";
import { StaffProfileForm } from "./profile-form";

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireRole("admin");
  const tab = (await searchParams).tab === "leave" ? "leave" : "team";
  const supabase = await createClient();
  const [{ data: load, error }, { data: profiles }, { data: leave }] = await Promise.all([
    supabase.rpc("staff_workload"),
    supabase.from("staff_profiles").select("*"),
    supabase.from("staff_leave").select("*, trainers(full_name)").order("status").order("start_date", { ascending: false }).limit(100),
  ]);
  const prof = new Map((profiles ?? []).map((p) => [p.trainer_id, p]));
  const pending = (leave ?? []).filter((l) => l.status === "pending");
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const current = (leave ?? []).filter((l) => (l.status === "pending" || l.status === "approved") && l.end_date >= today).slice(0, 30);
  const affected = await Promise.all(current.map((l) => supabase.rpc("sessions_during_leave", { p_leave: l.id }).then((r) => [l.id, r.data ?? []] as const)));
  const affBy = new Map(affected);
  const mentors = (load ?? []).filter((m) => m.status === "active").map((m) => ({ id: m.trainer_id, full_name: m.full_name }));

  return (
    <>
      <PageHeader title="Staff" description="Mentor HR details, workload and leave. Only admins see this page; mentors see only their own details and leave."
        actions={<Dialog title="Record leave" description="Leave you add here is approved at once." trigger={<Button variant="outline"><Plus /> Record leave</Button>}><LeaveForm mentors={mentors} /></Dialog>} />
      <div className="mb-4 flex gap-1 border-b border-line">
        {([["team", "Team & workload"], ["leave", `Leave${pending.length ? ` (${pending.length})` : ""}`]] as const).map(([k, l]) => (
          <Link key={k} href={`/admin/staff?tab=${k}`} className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-semibold", tab === k ? "border-brand-500 text-brand-700" : "border-transparent text-muted hover:text-ink")}>{l}</Link>
        ))}
      </div>
      {tab === "team" ? (
        error ? <Card><EmptyState title="Could not load workload" description="Run the staff SQL file in Supabase first." /></Card> : !load?.length ? <Card><EmptyState icon={UsersRound} title="No mentors yet" /></Card> : (
          <Card>
            <div className="overflow-x-auto"><Table>
              <THead><TR><TH>Mentor</TH><TH>Batches</TH><TH>Classes this week</TH><TH>Reviews waiting</TH><TH>Open tickets</TH><TH>Leave (next 30 days)</TH><TH>Employment</TH><TH /></TR></THead>
              <TBody>{load.map((m) => {
                const p = prof.get(m.trainer_id) ?? null;
                const over = m.max_weekly_hours != null && Number(m.hours_week) > m.max_weekly_hours;
                return (
                  <TR key={m.trainer_id}>
                    <TD><p className="font-semibold">{m.full_name}</p><p className="text-xs text-muted">{m.trainer_code} · <StatusBadge status={m.status} /></p></TD>
                    <TD>{m.batches}</TD>
                    <TD>{m.classes_week} · {Number(m.hours_week)} h{m.max_weekly_hours != null && <span className="text-xs text-muted"> / {m.max_weekly_hours} h</span>} {over && <Badge tone="red">Over limit</Badge>}</TD>
                    <TD>{m.reviews_waiting > 0 ? <Badge tone="amber">{m.reviews_waiting}</Badge> : 0}</TD>
                    <TD>{m.tickets_open}</TD>
                    <TD>{m.leave_days_upcoming ? `${m.leave_days_upcoming} day${m.leave_days_upcoming === 1 ? "" : "s"}` : "—"}</TD>
                    <TD className="text-sm">{p?.employment_type ? humanize(p.employment_type) : <span className="text-muted">Not recorded</span>}{p?.joining_date && <span className="block text-xs text-muted">since {formatDate(p.joining_date)}</span>}</TD>
                    <TD><Dialog wide title={`${m.full_name} · staff details`} description="Fill in only what the academy has on record." trigger={<Button size="sm" variant="outline">Details</Button>}><StaffProfileForm trainerId={m.trainer_id} p={p} admin /></Dialog></TD>
                  </TR>
                );
              })}</TBody>
            </Table></div>
          </Card>
        )
      ) : (
        <>
          <div className="mb-4"><InfoNote>Approved leave blocks new classes for that mentor on those days. Classes already scheduled are listed so you can reassign them in Sessions.</InfoNote></div>
          {!leave?.length ? <Card><EmptyState icon={CalendarOff} title="No leave requests" /></Card> : (
            <div className="space-y-3">
              {leave.map((l) => (
                <Card key={l.id}><CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{l.trainers?.full_name} <StatusBadge status={l.status} /></p>
                      <p className="text-sm">{humanize(l.kind)} · {formatDate(l.start_date)}{l.end_date !== l.start_date && ` to ${formatDate(l.end_date)}`}</p>
                      <p className="mt-1 text-sm text-muted">{l.reason}</p>
                      {l.review_note && <p className="mt-1 text-xs text-muted">Note: {l.review_note}</p>}
                      {l.reviewed_at && <p className="text-xs text-muted">Decided {formatDateTime(l.reviewed_at)}</p>}
                    </div>
                    {l.status === "pending" && (
                      <div className="flex gap-2">
                        <ConfirmAction action={decideLeave} fields={{ id: l.id, status: "approved" }} label="Approve" variant="primary" title="Approve this leave?" description="The mentor is notified. New classes on these days will be blocked for them." confirmLabel="Approve" />
                        <ConfirmAction action={decideLeave} fields={{ id: l.id, status: "rejected" }} label="Reject" title="Reject this leave?" reasonField={{ name: "review_note", label: "Reason (shown to the mentor)" }} confirmLabel="Reject" />
                      </div>
                    )}
                  </div>
                  {!!affBy.get(l.id)?.length && (
                    <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
                      <p className="font-semibold text-amber-800">Classes on these days</p>
                      <ul className="mt-1 list-disc pl-5">{affBy.get(l.id)!.map((s) => <li key={s.session_id}><Link className="underline" href={`/academics/sessions/${s.session_id}`}>{s.batch_code} · {s.title}</Link> · {formatDateTime(s.starts_at)}</li>)}</ul>
                    </div>
                  )}
                </CardBody></Card>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
