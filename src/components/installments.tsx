import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { deleteInstallment, saveInstallment } from "@/lib/actions/finance";
import { installmentSchedule, planSummary, type Installment, type InstallmentStatus } from "@/lib/domain/installments";
import { formatCurrency, formatDate, todayInAcademy } from "@/lib/utils";

const STATUS: Record<InstallmentStatus, [string, Tone]> = {
  paid: ["Paid", "green"], partially_paid: ["Part paid", "amber"], overdue: ["Overdue", "red"], due_soon: ["Due soon", "amber"], upcoming: ["Upcoming", "gray"],
};

type Row = Installment & { notes?: string | null };

function InstallmentForm({ feeId, row, nextPosition, maxAmount }: { feeId: string; row?: Row; nextPosition?: number; maxAmount: number }) {
  return (
    <ActionForm action={saveInstallment} resetOnSuccess={!row}>
      {row && <input type="hidden" name="id" value={row.id} />}
      <input type="hidden" name="fee_id" value={feeId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Installment no." name="position" required><Input id="position" name="position" type="number" min={1} max={60} defaultValue={row?.position ?? nextPosition ?? 1} /></FormField>
        <FormField label="Label (optional)" name="label"><Input id="label" name="label" placeholder="e.g. At admission" defaultValue={row?.label ?? ""} /></FormField>
        <FormField label="Amount (₹)" name="amount" required hint={`Up to ${formatCurrency(maxAmount)} can still be planned`}><Input id="amount" name="amount" type="number" min={1} step="1" defaultValue={row?.amount ?? ""} /></FormField>
        <FormField label="Due date" name="due_date" required><Input id="due_date" name="due_date" type="date" defaultValue={row?.due_date ?? ""} /></FormField>
      </div>
      <FormField label="Notes" name="notes"><Input id="notes" name="notes" defaultValue={row?.notes ?? ""} /></FormField>
      <div className="flex justify-end"><SubmitButton>{row ? "Save installment" : "Add installment"}</SubmitButton></div>
    </ActionForm>
  );
}

/**
 * Installment plan for one fee record. Statuses are worked out from the manually recorded payments
 * (oldest due date first); nothing here takes or processes a payment.
 */
export function InstallmentPlan({ feeId, items, amountPaid, payable, editable = false }: { feeId: string; items: Row[]; amountPaid: number; payable: number; editable?: boolean }) {
  const rows = installmentSchedule(items.map((i) => ({ ...i, amount: Number(i.amount) })), amountPaid, todayInAcademy());
  const sum = planSummary(rows, payable);
  const nextPos = Math.max(0, ...items.map((i) => i.position)) + 1;
  if (!editable && !rows.length) return null;
  return (
    <Card>
      <CardHeader title="Installment plan" description={editable ? "Planned due dates. Status follows the payments you record; the plan never marks anything paid by itself." : "Due dates agreed with the academy office"}
        action={editable && sum.unplanned > 0 && (
          <Dialog title="Add installment" trigger={<Button size="sm" variant="outline"><Plus /> Add installment</Button>}>
            <InstallmentForm feeId={feeId} nextPosition={nextPos} maxAmount={sum.unplanned} />
          </Dialog>
        )} />
      {!rows.length ? (
        <CardBody><p className="flex items-center gap-2 text-sm text-muted"><CalendarClock className="size-4" /> No installments planned. The single due date on the fee record applies.</p></CardBody>
      ) : (
        <>
          <Table>
            <THead><TR><TH>#</TH><TH>Due date</TH><TH>Amount</TH><TH>Covered</TH><TH>Status</TH>{editable && <TH className="text-right">Actions</TH>}</TR></THead>
            <TBody>
              {rows.map((r) => {
                const [label, tone] = STATUS[r.status];
                const original = items.find((i) => i.id === r.id);
                return (
                  <TR key={r.id}>
                    <TD>{r.position}{r.label && <span className="block text-xs text-muted">{r.label}</span>}</TD>
                    <TD className="whitespace-nowrap">{formatDate(r.due_date)}</TD>
                    <TD className="font-semibold">{formatCurrency(r.amount)}</TD>
                    <TD>{formatCurrency(r.covered)}{r.remaining > 0 && r.covered > 0 && <span className="block text-xs text-muted">{formatCurrency(r.remaining)} left</span>}</TD>
                    <TD><Badge tone={tone}>{label}</Badge></TD>
                    {editable && (
                      <TD>
                        <div className="flex justify-end gap-1">
                          <Dialog title="Edit installment" trigger={<Button size="icon" variant="ghost" aria-label="Edit installment"><Pencil /></Button>}>
                            <InstallmentForm feeId={feeId} row={original} maxAmount={sum.unplanned + r.amount} />
                          </Dialog>
                          <ConfirmAction action={deleteInstallment} fields={{ id: r.id, fee_id: feeId }} label={<Trash2 className="size-4" />} variant="ghost" size="icon"
                            title={`Remove installment ${r.position}?`} description="Only the planned due date is removed. Recorded payments are not affected." confirmVariant="danger" confirmLabel="Remove" />
                        </div>
                      </TD>
                    )}
                  </TR>
                );
              })}
            </TBody>
          </Table>
          {editable && sum.unplanned > 0 && <CardBody className="border-t border-line text-xs text-muted">{formatCurrency(sum.unplanned)} of the payable fee is not in any installment yet.</CardBody>}
        </>
      )}
    </Card>
  );
}
