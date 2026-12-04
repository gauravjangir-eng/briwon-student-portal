import Link from "next/link";
import { CalendarCheck, ChevronLeft, ChevronRight, ClipboardList, Coins, Gift, ShieldAlert, UserPlus, Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadDailyReport, reportDay, shiftDay } from "@/lib/daily-report";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate, formatTime, paymentMethodLabel, todayInAcademy } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const metadata = { title: "Daily report" };

export default async function DailyReportPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireRole("admin");
  const day = reportDay((await searchParams).day);
  const today = todayInAcademy();
  const r = await loadDailyReport(await createClient(), day, { money: true });
  const label = formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const live = r.sessions.filter((s) => s.status !== "cancelled");

  return (
    <>
      <PageHeader
        title="Daily report"
        description={`${label}${day === today ? " (today, updates live)" : ""}. Ask Briwon AI "aaj ki report" to hear it.`}
        back={{ href: "/admin/reports", label: "Reports" }}
        actions={
          <>
            <Link href={`/admin/reports/daily?day=${shiftDay(day, -1)}`} className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-3 text-sm font-medium hover:bg-brand-50 print:hidden"><ChevronLeft className="size-4" /> Previous day</Link>
            {day < today && <Link href={`/admin/reports/daily?day=${shiftDay(day, 1)}`} className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-3 text-sm font-medium hover:bg-brand-50 print:hidden">Next day <ChevronRight className="size-4" /></Link>}
            <form className="flex items-center gap-2 print:hidden">
              <label htmlFor="day" className="sr-only">Report date</label>
              <Input id="day" name="day" type="date" defaultValue={day} max={today} className="h-10 w-40" />
              <Button type="submit" variant="outline">Show</Button>
            </form>
            <PrintButton />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attendance" icon={CalendarCheck} tone={r.totals.rate == null ? "brand" : r.totals.rate >= 75 ? "green" : "amber"}
          value={r.totals.rate == null ? "—" : `${r.totals.rate}%`}
          hint={live.length ? `${r.totals.present} present · ${r.totals.late} late · ${r.totals.absent} absent${r.totals.notMarked ? ` · ${r.totals.notMarked} not marked` : ""}` : "No classes"} />
        <StatCard label="Fees collected" icon={Wallet} tone="green" value={formatCurrency(r.payments?.total ?? 0)} hint={`${r.payments?.count ?? 0} payment(s)${r.overdueFees ? ` · ${r.overdueFees} overdue` : ""}`} href="/admin/fees" />
        <StatCard label="New admissions" icon={UserPlus} tone="violet" value={r.admissions.length} hint={r.admissions.slice(0, 3).map((a) => a.name).join(", ") || "None"} href="/students" />
        <StatCard label="Assignments submitted" icon={ClipboardList} value={r.submissions.received} hint={`${r.submissions.late} late · ${r.submissions.pendingReview} waiting for review`} href="/academics/assignments" />
      </div>

      <Card className="mb-6">
        <CardHeader title="Classes and attendance" description="Each class on this day, with who was absent." />
        {!r.sessions.length ? <CardBody><EmptyState icon={CalendarCheck} title="No classes on this day" /></CardBody> : (
          <div className="overflow-x-auto">
            <Table>
              <THead><TR><TH>Time</TH><TH>Batch / class</TH><TH className="text-right">Present</TH><TH className="text-right">Late</TH><TH className="text-right">Absent</TH><TH className="text-right">Leave</TH><TH className="text-right">Not marked</TH><TH>Absent students</TH></TR></THead>
              <TBody>
                {r.sessions.map((s) => (
                  <TR key={s.id}>
                    <TD className="whitespace-nowrap">{formatTime(s.startsAt)}</TD>
                    <TD><Link href={`/academics/sessions/${s.id}`} className="font-medium text-brand-700 hover:underline">{s.batch}</Link> <span className="text-muted">· {s.title}</span>{s.status === "cancelled" && <span className="ml-1 text-xs text-red-700">(cancelled)</span>}</TD>
                    <TD className="text-right">{s.present}</TD>
                    <TD className="text-right">{s.late}</TD>
                    <TD className="text-right">{s.absent}</TD>
                    <TD className="text-right">{s.excused}</TD>
                    <TD className={s.notMarked ? "text-right font-semibold text-amber-700" : "text-right"}>{s.notMarked}</TD>
                    <TD className="text-sm">{s.absentNames.join(", ") || "—"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Money" />
          <CardBody className="space-y-2 text-sm">
            {r.payments && Object.keys(r.payments.byMethod).length ? Object.entries(r.payments.byMethod).map(([m, v]) => (
              <p key={m} className="flex justify-between"><span>{paymentMethodLabel(m)}</span><b>{formatCurrency(v)}</b></p>
            )) : <p className="text-muted">No payments recorded on this day.</p>}
            {r.overdueFees != null && <p className="flex justify-between border-t border-line pt-2"><Link href="/admin/fees?status=overdue" className="text-brand-700 hover:underline">Overdue fee records (now)</Link><b>{r.overdueFees}</b></p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Requests and activity" />
          <CardBody className="space-y-2 text-sm">
            <Row icon={CalendarCheck} label="Leave requests (new / pending now)" value={`${r.leave.requested} / ${r.leave.pending}`} href="/admin/attendance" />
            <Row icon={CalendarCheck} label="Attendance corrections pending" value={r.corrections.pending} href="/admin/attendance" />
            <Row icon={ShieldAlert} label="Blocked check-ins (wrong WiFi / location)" value={r.blockedCheckIns} href="/admin/settings/wifi" />
            <Row icon={Coins} label="Points awarded / deducted" value={`+${r.points.awarded} / −${r.points.deducted}`} href="/admin/points" />
            <Row icon={Gift} label="New referrals" value={r.referrals} href="/admin/referrals" />
            {r.admissions.length > 0 && <p className="border-t border-line pt-2"><b>Admitted:</b> {r.admissions.map((a) => `${a.name}${a.code ? ` (${a.code})` : ""}`).join(", ")}</p>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function Row({ icon: Icon, label, value, href }: { icon: typeof Coins; label: string; value: React.ReactNode; href: string }) {
  return (
    <p className="flex items-center justify-between gap-3">
      <Link href={href} className="inline-flex items-center gap-2 text-brand-700 hover:underline"><Icon className="size-4" aria-hidden /> {label}</Link>
      <b>{value}</b>
    </p>
  );
}
