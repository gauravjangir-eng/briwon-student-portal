import Link from "next/link";
import { LifeBuoy, Plus } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, searchTerm } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Pagination, StatCard } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PRIORITY_TONE, STATUS_TONE } from "./tones";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { TICKET_CATEGORIES, TICKET_STATUSES, TICKET_STATUS_LABELS } from "@/lib/erp-validation";
import { formatDateTime, humanize } from "@/lib/utils";
import { TicketForm } from "./ticket-form";

export const metadata = { title: "Support" };
type SP = { q?: string; status?: string; category?: string; mine?: string; page?: string };


export default async function SupportPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireViewer();
  const sp = await searchParams;
  const supabase = await createClient();
  const staff = user.role !== "student";
  const { page, pageSize, from, to } = pageParams(sp, 25);
  let q = supabase.from("support_tickets").select("id, ticket_no, subject, category, priority, status, last_activity_at, requester_id, requester_name, assigned_to", { count: "exact" })
    .order("last_activity_at", { ascending: false }).range(from, to);
  const scope = await ticketPreviewFilter(user);
  if (scope) q = q.or(scope);
  if (sp.status && (TICKET_STATUSES as readonly string[]).includes(sp.status)) q = q.eq("status", sp.status);
  else if (!sp.status) q = q.neq("status", "closed");
  if (sp.category && (TICKET_CATEGORIES as readonly string[]).includes(sp.category)) q = q.eq("category", sp.category);
  if (sp.mine === "assigned") q = q.eq("assigned_to", user.id);
  if (sp.mine === "raised") q = q.eq("requester_id", user.id);
  const t = searchTerm(sp.q);
  if (t) q = q.or(`subject.ilike.%${t}%,ticket_no.ilike.%${t}%`);
  const [{ data: tickets, count }, { data: counts }] = await Promise.all([
    q,
    scope ? supabase.from("support_tickets").select("status").or(scope) : supabase.from("support_tickets").select("status"),
  ]);
  const n = (s: string) => (counts ?? []).filter((c) => c.status === s).length;

  return (
    <>
      <PageHeader title={staff ? "Support helpdesk" : "Help & support"} description={staff ? "Tickets you are allowed to handle. Students only ever see their own tickets." : "Raise a ticket and track the reply. Only you and the academy staff handling it can see it."}
        actions={!user.preview && <Dialog wide title="New support ticket" description="Staff are notified at once." trigger={<Button><Plus /> New ticket</Button>}><TicketForm staff={staff} /></Dialog>} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Open" value={n("open")} tone="brand" />
        <StatCard label="In progress" value={n("in_progress")} tone="violet" />
        <StatCard label={staff ? "Waiting on requester" : "Waiting for you"} value={n("waiting_on_requester")} tone="amber" />
        <StatCard label="Resolved" value={n("resolved")} tone="green" />
      </div>
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Search subject or ticket number" filters={[
          { name: "status", label: "Status", options: TICKET_STATUSES.map((s) => ({ value: s, label: TICKET_STATUS_LABELS[s] })) },
          { name: "category", label: "Category", options: TICKET_CATEGORIES.map((c) => ({ value: c, label: humanize(c) })) },
          ...(staff ? [{ name: "mine", label: "Show", options: [{ value: "assigned", label: "Assigned to me" }, { value: "raised", label: "Raised by me" }] }] : []),
        ]} />
        {!tickets?.length ? <EmptyState icon={LifeBuoy} title="No tickets" description={sp.status || sp.q ? "Nothing matches these filters." : staff ? "No open tickets you can handle." : "You have not raised any ticket yet."} /> : (
          <>
            <Table>
              <THead><TR><TH>Ticket</TH><TH>Subject</TH>{staff && <TH>Raised by</TH>}<TH>Category</TH><TH>Priority</TH><TH>Status</TH><TH>Last activity</TH></TR></THead>
              <TBody>
                {tickets.map((k) => (
                  <TR key={k.id}>
                    <TD className="whitespace-nowrap font-mono text-xs">{k.ticket_no}</TD>
                    <TD><Link href={`/support/${k.id}`} className="font-medium text-brand-700 hover:underline">{k.subject}</Link>{k.assigned_to === user.id && <Badge tone="violet" className="ml-2">Assigned to you</Badge>}</TD>
                    {staff && <TD>{k.requester_id === user.id ? "You" : k.requester_name}</TD>}
                    <TD>{humanize(k.category)}</TD>
                    <TD><Badge tone={PRIORITY_TONE[k.priority]}>{humanize(k.priority)}</Badge></TD>
                    <TD><Badge tone={STATUS_TONE[k.status]}>{TICKET_STATUS_LABELS[k.status as keyof typeof TICKET_STATUS_LABELS] ?? k.status}</Badge></TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDateTime(k.last_activity_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/support" />
          </>
        )}
      </Card>
    </>
  );
}

/**
 * Admin preview: the tickets this student or mentor can see (same rule as the database: their own,
 * and for a mentor, assigned to them or academic/attendance tickets of students they teach).
 */
async function ticketPreviewFilter(user: Awaited<ReturnType<typeof requireViewer>>) {
  const scope = await previewScope(user);
  if (!scope) return null;
  if (user.role === "student") return `requester_id.eq.${user.id}`;
  const students = scope.studentIds.join(",");
  return `requester_id.eq.${user.id},assigned_to.eq.${user.id},and(category.in.(academic,attendance),student_id.in.(${students}))`;
}
