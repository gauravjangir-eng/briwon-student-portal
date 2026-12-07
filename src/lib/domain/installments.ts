/**
 * Manual fee installment plan. There is no payment gateway: the amount paid
 * is the sum of payment records an admin entered by hand. This works out,
 * oldest due date first, how much of that money covers each installment.
 */

export type Installment = { id: string; position: number; label: string | null; amount: number; due_date: string };
export type InstallmentStatus = "paid" | "partially_paid" | "overdue" | "due_soon" | "upcoming";
export type InstallmentRow = Installment & { covered: number; remaining: number; status: InstallmentStatus };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function installmentSchedule(items: Installment[], amountPaid: number, today: string, dueSoonDays = 7): InstallmentRow[] {
  let pool = Math.max(0, round2(amountPaid));
  const soon = addDays(today, dueSoonDays);
  return [...items]
    .sort((a, b) => (a.due_date === b.due_date ? a.position - b.position : a.due_date < b.due_date ? -1 : 1))
    .map((i) => {
      const covered = round2(Math.min(pool, i.amount));
      pool = round2(pool - covered);
      const remaining = round2(i.amount - covered);
      let status: InstallmentStatus;
      if (remaining <= 0) status = "paid";
      else if (i.due_date < today) status = "overdue";
      else if (covered > 0) status = "partially_paid";
      else if (i.due_date <= soon) status = "due_soon";
      else status = "upcoming";
      return { ...i, covered, remaining, status };
    });
}

/** Totals for a plan against what is payable (total minus waiver). */
export function planSummary(items: Installment[], payable: number) {
  const planned = round2(items.reduce((s, i) => s + i.amount, 0));
  return { planned, unplanned: round2(Math.max(0, payable - planned)), overPlanned: planned > payable };
}
