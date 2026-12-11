import Link from "next/link";
import { BellRing, Coins, Medal, MinusCircle, PlusCircle, Trophy, TriangleAlert, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/client";
import { PointsHistory } from "@/components/points";
import { reviewDeduction, sendPointsReminders } from "@/lib/actions/points";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Points overview" };

type Ranked = { student_id: string; balance: number; earned: number; deducted: number };

export default async function PointsOverviewPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: summary }, { data: requests }, { data: recent }, { data: lastReminder }] = await Promise.all([
    supabase.from("student_points_summary").select("student_id, balance, earned, deducted"),
    supabase.from("points_requests").select("id, points, reason, created_at, students(id, full_name, student_code), profiles!points_requests_requested_by_fkey(full_name)").eq("status", "pending").order("created_at"),
    supabase.from("points_transactions").select("id, created_at, points, requested_points, kind, source_type, reason, reversed_at, student_id, students(full_name), profiles!points_transactions_created_by_fkey(full_name)").order("created_at", { ascending: false }).limit(20),
    supabase.from("audit_logs").select("created_at, details").eq("action", "points_reminder").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const rows: Ranked[] = (summary ?? []).filter((r): r is Ranked => !!r.student_id).map((r) => ({ student_id: r.student_id, balance: r.balance ?? 0, earned: r.earned ?? 0, deducted: r.deducted ?? 0 }));
  const totalEarned = rows.reduce((n, r) => n + r.earned, 0);
  const totalDeducted = rows.reduce((n, r) => n + r.deducted, 0);
  const average = rows.length ? Math.round(rows.reduce((n, r) => n + r.balance, 0) / rows.length) : 0;
  const top = [...rows].sort((a, b) => b.balance - a.balance).slice(0, 5);
  const low = [...rows].sort((a, b) => a.balance - b.balance).filter((r) => r.balance <= 0 || r.balance < average / 2).slice(0, 5);

  const ids = [...new Set([...top, ...low].map((r) => r.student_id))];
  const { data: students } = ids.length ? await supabase.from("students").select("id, full_name, student_code").in("id", ids) : { data: [] };
  const name = new Map((students ?? []).map((s) => [s.id, s]));
  const pending = requests?.length ?? 0;
  const lastSent = lastReminder as { created_at: string; details: { students?: number } | null } | null;

  return (
    <>
      <PageHeader title="Points" description="Who is earning, who needs a push, and what is waiting for your approval."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/academics/points">Student points</Link></Button>
            <Button asChild variant="outline"><Link href="/admin/points/rules">Points rules</Link></Button>
            <Button asChild variant="outline"><Link href="/admin/points/badges">Badges</Link></Button>
          </div>
        } />

      {/* Highlights */}
      <section className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 via-amber-300 to-yellow-200 p-5 text-amber-950 shadow-card sm:p-6">
        <Trophy className="pointer-events-none absolute -right-4 -top-4 size-36 text-amber-500/30" aria-hidden />
        <div className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Highlight label="Points earned" value={`+${totalEarned.toLocaleString("en-IN")}`} />
          <Highlight label="Points deducted" value={`-${totalDeducted.toLocaleString("en-IN")}`} />
          <Highlight label="Average balance" value={average.toLocaleString("en-IN")} />
          <Highlight label="Top balance" value={top[0] ? `${top[0].balance} · ${name.get(top[0].student_id)?.full_name?.split(/\s+/)[0] ?? "—"}` : "—"} />
        </div>
      </section>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Students with points" value={rows.length} icon={Users} />
        <StatCard label="Pending deductions" value={pending} icon={MinusCircle} tone={pending ? "amber" : "brand"} href="#requests" />
        <StatCard label="Earned (all time)" value={totalEarned.toLocaleString("en-IN")} icon={PlusCircle} tone="green" />
        <StatCard label="Need a push" value={low.length} icon={TriangleAlert} tone={low.length ? "red" : "brand"} hint="Zero or low balance" />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Top students" description="Highest balances" />
          {!top.length ? <EmptyState icon={Medal} title="No points yet" /> : (
            <ol className="divide-y divide-line">
              {top.map((r, i) => {
                const s = name.get(r.student_id);
                return (
                  <li key={r.student_id} className="flex items-center gap-3 px-5 py-3">
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                      i === 0 ? "bg-amber-400 text-amber-950" : i === 1 ? "bg-slate-200 text-slate-700" : i === 2 ? "bg-orange-200 text-orange-900" : "bg-brand-50 text-brand-700")}>{i + 1}</span>
                    <Link href={`/academics/points?student=${r.student_id}`} className="min-w-0 flex-1 hover:underline">
                      <p className="truncate font-medium">{s?.full_name ?? "Student"}</p>
                      <p className="font-mono text-xs text-muted">{s?.student_code}</p>
                    </Link>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 font-display text-sm font-bold tabular-nums text-amber-900">{r.balance}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card>
          <CardHeader title="Need a push" description="Zero or low balances" />
          {!low.length ? <EmptyState icon={Coins} title="Everyone is doing well" /> : (
            <ul className="divide-y divide-line">
              {low.map((r) => {
                const s = name.get(r.student_id);
                return (
                  <li key={r.student_id} className="flex items-center gap-3 px-5 py-3">
                    <Link href={`/academics/points?student=${r.student_id}`} className="min-w-0 flex-1 hover:underline">
                      <p className="truncate font-medium">{s?.full_name ?? "Student"}</p>
                      <p className="font-mono text-xs text-muted">{s?.student_code}</p>
                    </Link>
                    <span className={cn("rounded-full px-2.5 py-1 font-display text-sm font-bold tabular-nums", r.balance < 0 ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700")}>{r.balance}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Points reminder" description="Tell every active student their balance" />
          <CardBody className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <BellRing className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>Each active student gets a notification with their current points and a nudge to keep earning. It also goes out automatically every Monday at 9:00 AM.</p>
            </div>
            <p className="text-xs text-muted">
              {lastSent ? <>Last sent by an admin {formatDateTime(lastSent.created_at)}{lastSent.details?.students != null && <> to {lastSent.details.students} student(s)</>}.</> : "Not sent by an admin yet."}
            </p>
            <ConfirmAction action={sendPointsReminders} fields={{}} label={<><BellRing /> Send points reminder</>} variant="primary" size="md"
              title="Send a points reminder?" description="Every active student with a portal account gets a notification with their points balance." confirmLabel="Send reminder" />
          </CardBody>
        </Card>
      </div>

      <Card className="mb-6" >
        <div id="requests" className="scroll-mt-24" />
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

      <Card>
        <CardHeader title="Recent transactions" description="All students. Reverse a mistake with a reason; the correction is added as a new row." />
        <PointsHistory canReverse rows={(recent ?? []).map((t) => ({ ...t, reason: `${t.students?.full_name}: ${t.reason}`, actor_name: t.profiles?.full_name || "System" }))} />
      </Card>
    </>
  );
}

function Highlight({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/50 px-4 py-3 backdrop-blur-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-900/80">{label}</p>
      <p className="mt-1 truncate font-display text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
