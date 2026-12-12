import Link from "next/link";
import { Coins } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, pointsFor, searchTerm } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PointsHistory, PointsStaffActions, PointsStats } from "@/components/points";
import { cn } from "@/lib/utils";

export const metadata = { title: "Student points" };

type SP = { q?: string; page?: string; student?: string };

export default async function PointsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireViewer("admin", "trainer");
  const isAdmin = user.role === "admin";
  const sp = await searchParams;
  const supabase = await createClient();
  const { page, pageSize, from, to } = pageParams(sp, 25);

  // Students the user may see (RLS: admin all, trainer their batches)
  let q = supabase.from("students").select("id, full_name, student_code", { count: "exact" }).is("archived_at", null).order("full_name").range(from, to);
  const scope = await previewScope(user); // admin preview of a mentor: the students they teach
  if (scope) q = q.in("id", scope.studentIds);
  const term = searchTerm(sp.q);
  if (term) q = q.or(`full_name.ilike.%${term}%,student_code.ilike.%${term}%`);
  const [{ data: students, count }, { data: rule }, { data: myRequests }] = await Promise.all([
    q,
    supabase.from("points_rules").select("points, enabled").eq("key", "behaviour_bonus").single(),
    isAdmin ? Promise.resolve({ data: [] }) : supabase.from("points_requests").select("id, points, reason, status, review_note, created_at, students(full_name)").eq("requested_by", user.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const ids = (students ?? []).map((s) => s.id);
  const { data: sums } = ids.length ? await supabase.from("student_points_summary").select("student_id, balance, earned, deducted").in("student_id", ids) : { data: [] };
  const byId = new Map((sums ?? []).map((s) => [s.student_id, s]));
  const focus = sp.student ? await pointsFor(supabase, sp.student, 300) : null;
  const focusStudent = sp.student ? (students ?? []).find((s) => s.id === sp.student) ?? (await supabase.from("students").select("id, full_name, student_code").eq("id", sp.student).maybeSingle()).data : null;
  const maxBonus = rule?.enabled ? rule.points : 0;

  return (
    <>
      <PageHeader title="Student points" description={isAdmin ? "Balances for every student. Top students, deduction requests and reminders are under Points Overview." : "Points for the students in your batches. Bonuses apply at once; deductions go to an admin for approval."}
        actions={isAdmin && <Button asChild variant="outline"><Link href="/admin/points">Points overview</Link></Button>} />
      {focus && focusStudent && (
        <Card className="mb-6">
          <CardHeader title={`${focusStudent.full_name} · ${focusStudent.student_code}`} description="Full points history"
            action={<div className="flex items-center gap-2">{maxBonus > 0 && <PointsStaffActions studentId={focusStudent.id} isAdmin={isAdmin} maxBonus={maxBonus} />}<Button asChild size="sm" variant="ghost"><Link href="/academics/points">Close</Link></Button></div>} />
          <CardBody><PointsStats s={focus.summary} /></CardBody>
          <PointsHistory rows={focus.rows} studentId={focusStudent.id} canReverse={isAdmin} />
        </Card>
      )}
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Search by name or Student ID" />
        {!students?.length ? <EmptyState icon={Coins} title="No students" /> : (
          <>
            <Table>
              <THead><TR><TH>Student</TH><TH className="text-right">Balance</TH><TH className="text-right">Earned</TH><TH className="text-right">Deducted</TH><TH className="text-right">Actions</TH></TR></THead>
              <TBody>
                {students.map((s) => {
                  const sum = byId.get(s.id);
                  return (
                    <TR key={s.id}>
                      <TD><Link href={`/academics/points?student=${s.id}`} className="font-semibold text-brand-700 hover:underline">{s.full_name}</Link><p className="font-mono text-xs text-muted">{s.student_code}</p></TD>
                      <TD className="text-right"><span className={cn("inline-block min-w-12 rounded-full px-2.5 py-0.5 text-center font-display text-base font-bold tabular-nums", (sum?.balance ?? 0) > 0 ? "bg-amber-100 text-amber-900" : (sum?.balance ?? 0) < 0 ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-600")}>{sum?.balance ?? 0}</span></TD>
                      <TD className="text-right text-emerald-700">+{sum?.earned ?? 0}</TD>
                      <TD className="text-right text-red-700">-{sum?.deducted ?? 0}</TD>
                      <TD><div className="flex justify-end">{maxBonus > 0 ? <PointsStaffActions studentId={s.id} isAdmin={isAdmin} maxBonus={maxBonus} /> : <Button asChild size="sm" variant="ghost"><Link href={`/academics/points?student=${s.id}`}>History</Link></Button>}</div></TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/academics/points" />
          </>
        )}
      </Card>
      {!isAdmin && !!myRequests?.length && (
        <Card className="mt-6">
          <CardHeader title="My deduction requests" />
          <Table>
            <THead><TR><TH>Student</TH><TH>Points</TH><TH>Reason</TH><TH>Status</TH></TR></THead>
            <TBody>
              {myRequests.map((r) => (
                <TR key={r.id}><TD>{r.students?.full_name}</TD><TD className="text-red-700">{r.points}</TD><TD className="text-sm">{r.reason}{r.review_note && <span className="block text-xs text-muted">Admin: {r.review_note}</span>}</TD><TD className="capitalize">{r.status}</TD></TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
