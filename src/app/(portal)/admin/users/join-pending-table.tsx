"use client";
import { useState } from "react";
import { CheckCircle2, Inbox } from "lucide-react";
import { EmptyState } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction, Dialog } from "@/components/ui/client";
import { AccessPanel, type AccessShareData } from "@/components/access-panel";
import { rejectJoinRequest } from "@/lib/actions/join";
import { formatDateTime } from "@/lib/utils";
import { JoinApproveForm } from "./join-approve-form";

type BatchOpt = { id: string; code: string; name: string; status: string; course_id?: string; courses: { name: string } | null };
type Role = "student" | "mentor" | "admin";
export type PendingJoin = { id: string; full_name: string; email: string; phone: string; requested_role: string; course_id: string | null; course: string | null; message: string | null; created_at: string };
const ROLE_LABEL: Record<string, string> = { student: "Student", mentor: "Mentor", admin: "Admin" };

/**
 * Pending requests with Approve / Reject. The login made on approval is kept here (not in the row's
 * dialog), so it stays on screen after the approved row leaves the list.
 */
export function JoinPendingTable({ rows, batches, canInvite }: { rows: PendingJoin[]; batches: BatchOpt[]; canInvite: boolean }) {
  const [done, setDone] = useState<AccessShareData | null>(null);
  return (
    <>
      {done && (
        <div className="border-b border-line bg-emerald-50/50 p-4" data-testid="join-approved">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="size-4" /> Login ready for {done.name}. Send it now; the password is not shown again.</p>
          <AccessPanel access={done} />
          <div className="mt-3 flex justify-end"><Button size="sm" variant="outline" onClick={() => setDone(null)}>Done</Button></div>
        </div>
      )}
      {!rows.length ? (
        <EmptyState icon={Inbox} title="No requests waiting" description="When someone fills the join link, they appear here." />
      ) : (
        <Table>
          <THead><TR><TH>Name</TH><TH>Asked for</TH><TH>Message</TH><TH>Sent</TH><TH className="text-right">Decision</TH></TR></THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.id}>
                <TD><p className="font-semibold">{r.full_name}</p><p className="text-xs text-muted">{r.email} · {r.phone}</p></TD>
                <TD><Badge tone={r.requested_role === "admin" ? "red" : r.requested_role === "mentor" ? "violet" : "blue"}>{ROLE_LABEL[r.requested_role]}</Badge>{r.course && <span className="mt-1 block text-xs text-muted">{r.course}</span>}</TD>
                <TD className="max-w-64 text-xs text-muted">{r.message ?? "—"}</TD>
                <TD className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</TD>
                <TD>
                  <div className="flex justify-end gap-2">
                    <Dialog wide title={`Approve ${r.full_name}`} description={`${r.email} · ${r.phone}`} trigger={<Button size="sm" disabled={!canInvite}><CheckCircle2 /> Approve</Button>}>
                      <JoinApproveForm id={r.id} requestedRole={r.requested_role as Role} batches={batches} courseId={r.course_id} onDone={setDone} />
                    </Dialog>
                    <ConfirmAction action={rejectJoinRequest} fields={{ id: r.id }} label="Reject" title={`Reject ${r.full_name}?`}
                      description="No account is created. They can fill the form again later." confirmVariant="danger" confirmLabel="Reject" />
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </>
  );
}
