import { Link2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { InfoNote } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { JoinPendingTable } from "./join-pending-table";
import { ShareJoinLink } from "./share-join-link";

type BatchOpt = { id: string; code: string; name: string; status: string; course_id?: string; courses: { name: string } | null };
const ROLE_LABEL: Record<string, string> = { student: "Student", mentor: "Mentor", admin: "Admin" };

/** User management → Join requests: the shareable link, pending requests (approve / reject) and the latest decisions. */
export async function JoinRequests({ batches, canInvite }: { batches: BatchOpt[]; canInvite: boolean }) {
  const supabase = await createClient();
  const [{ data: pending, error }, { data: decided }] = await Promise.all([
    supabase.from("access_requests").select("id, full_name, email, phone, requested_role, course_id, message, created_at, courses(name)")
      .eq("status", "pending").order("created_at").limit(200),
    supabase.from("access_requests").select("id, full_name, email, status, approved_role, decided_at, decision_note")
      .neq("status", "pending").order("decided_at", { ascending: false }).limit(20),
  ]);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Share the join link" description="Send this one link to new students, mentors or staff. Their request appears below; you approve it, choose the access and the password here." />
        <CardBody><ShareJoinLink siteUrl={env.siteUrl} /></CardBody>
      </Card>

      {error && <InfoNote tone="amber">Join requests need the database update <code>20261205000100_join_requests_low_points.sql</code>. Until it is applied the link shows the form but requests cannot be saved.</InfoNote>}
      {!canInvite && <InfoNote tone="amber">Approving needs <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server.</InfoNote>}

      <Card>
        <CardHeader title={`Waiting for approval${pending?.length ? ` (${pending.length})` : ""}`} />
        <JoinPendingTable canInvite={canInvite} batches={batches} rows={(pending ?? []).map((r) => ({
          id: r.id, full_name: r.full_name, email: r.email, phone: r.phone, requested_role: r.requested_role, course_id: r.course_id,
          course: r.courses?.name ?? null, message: r.message, created_at: r.created_at,
        }))} />
      </Card>

      {!!decided?.length && (
        <Card>
          <CardHeader title="Recently decided" />
          <Table>
            <THead><TR><TH>Name</TH><TH>Decision</TH><TH>When</TH></TR></THead>
            <TBody>
              {decided.map((r) => (
                <TR key={r.id}>
                  <TD><p className="font-semibold">{r.full_name}</p><p className="text-xs text-muted">{r.email}</p></TD>
                  <TD>{r.status === "approved" ? <Badge tone="green">Approved · {ROLE_LABEL[r.approved_role ?? ""] ?? ""}</Badge> : <Badge tone="gray">Rejected</Badge>}</TD>
                  <TD className="text-xs">{r.decided_at ? formatDateTime(r.decided_at) : "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted"><Link2 className="size-3.5" /> Links use the portal address {env.siteUrl}. Change it with NEXT_PUBLIC_SITE_URL in Vercel when you add your own domain.</p>
    </div>
  );
}
