import { randomUUID } from "node:crypto";
import { Coins, Minus, Plus, Undo2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Textarea } from "@/components/ui/input";
import { adjustPoints, awardBonus, requestDeduction, reverseTransaction } from "@/lib/actions/points";
import { cn, formatDateTime } from "@/lib/utils";

export type PointsSummary = { balance: number; earned: number; deducted: number; corrections: number };
export type PointsRow = { id: string; created_at: string; points: number; requested_points: number; kind: string; source_type: string; reason: string; reversed_at: string | null; actor_name: string };

const SOURCE_LABELS: Record<string, string> = {
  attendance: "Attendance", late_streak: "Attendance", submission: "Assignment", assignment_missed: "Assignment",
  project_submission: "Mini-project", assessment_result: "Assessment", behaviour: "Behaviour", manual: "Adjustment", reversal: "Correction",
};

export const emptySummary: PointsSummary = { balance: 0, earned: 0, deducted: 0, corrections: 0 };

function Signed({ n, className }: { n: number; className?: string }) {
  return <span className={cn("font-semibold tabular-nums", n > 0 ? "text-emerald-700" : n < 0 ? "text-red-700" : "text-muted", className)}>{n > 0 ? `+${n}` : n}</span>;
}

export function PointsStats({ s }: { s: PointsSummary }) {
  return (
    <div className="grid grid-cols-3 gap-3 text-center">
      <div className="rounded-xl bg-brand-50 p-3"><p className="text-xs text-muted">Balance</p><p className="font-display text-2xl font-bold text-brand-700">{s.balance}</p></div>
      <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-muted">Earned</p><p className="font-display text-2xl font-bold text-emerald-700">+{s.earned}</p></div>
      <div className="rounded-xl bg-red-50 p-3"><p className="text-xs text-muted">Deducted</p><p className="font-display text-2xl font-bold text-red-700">-{s.deducted}</p></div>
    </div>
  );
}

/** History table. Admins can reverse rows. */
export function PointsHistory({ rows, studentId, canReverse = false, compact = false }: { rows: PointsRow[]; studentId?: string; canReverse?: boolean; compact?: boolean }) {
  if (!rows.length) return <EmptyState icon={Coins} title="No points yet" description="Points appear here as attendance, assignments, projects and assessments are recorded." />;
  return (
    <Table>
      <THead><TR><TH>When</TH><TH>Activity</TH>{!compact && <TH>Related to</TH>}<TH className="text-right">Points</TH>{!compact && <TH>By</TH>}{canReverse && <TH className="text-right">Correct</TH>}</TR></THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.id} className={r.reversed_at ? "opacity-60" : ""}>
            <TD className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</TD>
            <TD className="text-sm">{r.reason}{r.reversed_at && <Badge tone="gray" className="ml-1">Reversed</Badge>}</TD>
            {!compact && <TD className="text-xs text-muted">{SOURCE_LABELS[r.source_type] ?? r.source_type}</TD>}
            <TD className="text-right"><Signed n={r.points} />{r.points !== r.requested_points && <span className="block text-[11px] text-muted">asked {r.requested_points}</span>}</TD>
            {!compact && <TD className="text-xs text-muted">{r.actor_name}</TD>}
            {canReverse && (
              <TD className="text-right">
                {!r.reversed_at && r.kind !== "reversal" && (
                  <ConfirmAction action={reverseTransaction} fields={{ id: r.id, ...(studentId ? { student_id: studentId } : {}) }} label={<Undo2 className="size-4" />} variant="ghost" size="icon"
                    title="Reverse this transaction?" description="A correction row is added with the opposite points. Nothing is deleted." confirmVariant="danger" confirmLabel="Reverse" reasonField={{ name: "reason", label: "Reason" }} />
                )}
              </TD>
            )}
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

/** Staff actions for one student: bonus (trainer/admin), deduction request (trainer/admin), adjustment (admin). */
export function PointsStaffActions({ studentId, isAdmin, maxBonus }: { studentId: string; isAdmin: boolean; maxBonus: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Dialog title="Award a behaviour bonus" description={`For professional behaviour or a helpful contribution. 1 to ${maxBonus} points, with a reason.`} trigger={<Button size="sm" variant="outline"><Plus /> Bonus</Button>}>
        <ActionForm action={awardBonus}>
          <input type="hidden" name="student_id" value={studentId} /><input type="hidden" name="key" value={randomUUID()} />
          <FormField label="Points" name="points" required><Input id="points" name="points" type="number" min={1} max={maxBonus} defaultValue={1} /></FormField>
          <FormField label="Reason" name="reason" required><Textarea id="reason" name="reason" placeholder="e.g. Helped classmates debug their project" /></FormField>
          <div className="flex justify-end"><SubmitButton>Award</SubmitButton></div>
        </ActionForm>
      </Dialog>
      {!isAdmin && (
        <Dialog title="Request a deduction" description="An admin reviews every deduction before it is applied." trigger={<Button size="sm" variant="ghost"><Minus /> Request deduction</Button>}>
          <ActionForm action={requestDeduction}>
            <input type="hidden" name="student_id" value={studentId} />
            <FormField label="Points to deduct" name="points" required hint="1 to 20"><Input id="points" name="points" type="number" min={1} max={20} defaultValue={1} /></FormField>
            <FormField label="Reason" name="reason" required><Textarea id="reason" name="reason" /></FormField>
            <div className="flex justify-end"><SubmitButton>Send request</SubmitButton></div>
          </ActionForm>
        </Dialog>
      )}
      {isAdmin && (
        <Dialog title="Adjust points" description="Corrects a mistake. Use a negative number to deduct. The reason is kept in the history and audit log." trigger={<Button size="sm" variant="ghost">Adjust</Button>}>
          <ActionForm action={adjustPoints}>
            <input type="hidden" name="student_id" value={studentId} /><input type="hidden" name="key" value={randomUUID()} />
            <FormField label="Points (+ or −)" name="points" required><Input id="points" name="points" type="number" min={-100} max={100} /></FormField>
            <FormField label="Reason" name="reason" required><Textarea id="reason" name="reason" /></FormField>
            <div className="flex justify-end"><SubmitButton>Save adjustment</SubmitButton></div>
          </ActionForm>
        </Dialog>
      )}
    </div>
  );
}

/** Card used on the student dashboard and the staff student profile. */
export function PointsCard({ summary, rows, title = "Points", action, footer }: { summary: PointsSummary; rows: PointsRow[]; title?: string; action?: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} action={action} />
      <CardBody className="space-y-4">
        <PointsStats s={summary} />
        {rows.length ? (
          <ul className="space-y-1.5 text-sm">
            {rows.map((r) => (
              <li key={r.id} className={cn("flex items-start justify-between gap-3", r.reversed_at && "opacity-60")}>
                <span className="min-w-0"><span className="line-clamp-1">{r.reason}</span><span className="block text-xs text-muted">{formatDateTime(r.created_at)}</span></span>
                <Signed n={r.points} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No points yet.</p>}
        {footer}
      </CardBody>
    </Card>
  );
}
