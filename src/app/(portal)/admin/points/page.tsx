import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { PointsHistory } from "@/components/points";
import { reviewDeduction, saveRules } from "@/lib/actions/points";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Points & rules" };

export default async function AdminPointsPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: rules }, { data: st }, { data: requests }, { data: recent }] = await Promise.all([
    supabase.from("points_rules").select("*").order("sort_order"),
    supabase.from("academy_settings").select("points_allow_negative, points_start_at").eq("id", 1).single(),
    supabase.from("points_requests").select("id, points, reason, created_at, students(id, full_name, student_code), profiles!points_requests_requested_by_fkey(full_name)").eq("status", "pending").order("created_at"),
    supabase.from("points_transactions").select("id, created_at, points, requested_points, kind, source_type, reason, reversed_at, student_id, students(full_name), profiles!points_transactions_created_by_fkey(full_name)").order("created_at", { ascending: false }).limit(30),
  ]);

  return (
    <>
      <PageHeader title="Points & rules" description="Configure how points are earned and lost, approve deduction requests and correct mistakes."
        actions={<Button asChild variant="outline"><Link href="/academics/points">Student balances</Link></Button>} />

      <Card className="mb-6">
        <CardHeader title="Deduction requests" description="Trainers' requested deductions. Nothing is deducted until you approve." />
        {!requests?.length ? <EmptyState title="No pending requests" /> : (
          <Table>
            <THead><TR><TH>Requested</TH><TH>Student</TH><TH>Points</TH><TH>Reason</TH><TH>By</TH><TH className="text-right">Decision</TH></TR></THead>
            <TBody>
              {requests.map((r) => (
                <TR key={r.id}>
                  <TD className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</TD>
                  <TD><Link href={`/academics/points?student=${r.students?.id}`} className="font-medium text-brand-700 hover:underline">{r.students?.full_name}</Link></TD>
                  <TD className="font-semibold text-red-700">{r.points}</TD>
                  <TD className="max-w-xs text-sm">{r.reason}</TD>
                  <TD className="text-xs text-muted">{r.profiles?.full_name}</TD>
                  <TD>
                    <div className="flex justify-end gap-2">
                      <ConfirmAction action={reviewDeduction} fields={{ id: r.id, approve: "true" }} label="Approve" variant="outline" title={`Deduct ${Math.abs(r.points)} point(s)?`} description={r.reason} confirmLabel="Approve" />
                      <ConfirmAction action={reviewDeduction} fields={{ id: r.id, approve: "false" }} label="Reject" variant="ghost" title="Reject this request?" confirmVariant="danger" confirmLabel="Reject" reasonField={{ name: "note", label: "Note for the trainer" }} />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Card className="mb-6">
        <CardHeader title="Rules" description="Changing a value or switching a rule off creates a new rule version. Past transactions keep the value they were given." />
        <ActionForm action={saveRules} onSuccessClose={false}>
          <Table>
            <THead><TR><TH>Rule</TH><TH className="w-28">Points</TH><TH className="w-20">On</TH><TH className="w-24">Version</TH></TR></THead>
            <TBody>
              {(rules ?? []).map((r) => (
                <TR key={r.key}>
                  <TD><p className="font-medium">{r.label}</p><p className="text-xs text-muted">{r.description}</p></TD>
                  <TD><Input name={`points:${r.key}`} type="number" defaultValue={r.points} min={r.key === "behaviour_bonus" ? 1 : -100} max={r.key === "behaviour_bonus" ? 20 : 100} aria-label={`Points for ${r.label}`} /></TD>
                  <TD><input type="checkbox" name={`enabled:${r.key}`} defaultChecked={r.enabled} className="size-4 accent-brand-700" aria-label={`${r.label} on`} /></TD>
                  <TD><Badge tone="gray">v{r.version}</Badge></TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <CardBody className="space-y-3 border-t border-line">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_negative" defaultChecked={st?.points_allow_negative ?? false} className="size-4 accent-brand-700" /> Allow a student&apos;s balance to go below 0</label>
            <InfoNote>
              Points count activity from {formatDate(st?.points_start_at)} onwards, so existing records were not back-dated. Attendance points are given when a class is marked completed, or by the daily job for classes that ended over a day ago.
              &ldquo;Missed assignment&rdquo; penalties are applied by the daily job (Dashboard → Run daily alerts), once per assignment.
            </InfoNote>
            <div className="flex justify-end"><SubmitButton>Save rules</SubmitButton></div>
          </CardBody>
        </ActionForm>
      </Card>

      <Card>
        <CardHeader title="Recent transactions" description="All students. Reverse a mistake with a reason; the correction is added as a new row." />
        <PointsHistory canReverse rows={(recent ?? []).map((t) => ({ ...t, reason: `${t.students?.full_name}: ${t.reason}`, actor_name: t.profiles?.full_name || "System" }))} />
      </Card>
    </>
  );
}
