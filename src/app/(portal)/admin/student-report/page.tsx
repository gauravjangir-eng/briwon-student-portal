import Link from "next/link";
import { AlertTriangle, CalendarCheck, CalendarX2, Download, NotebookPen, Plane, Search, UserX, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadStudentReport, type ReportEntry } from "@/lib/student-report";
import { needsMessage } from "@/lib/student-report-rules";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StudentReportCard, type FollowupNote } from "@/components/student-report";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "Student report" };

const VIEWS = [
  { key: "attention", label: "Needs action", icon: AlertTriangle },
  { key: "today", label: "Today's attendance", icon: CalendarCheck },
  { key: "leave", label: "Leave", icon: Plane },
  { key: "message", label: "To message", icon: UserX },
  { key: "followups", label: "Follow-ups", icon: NotebookPen },
  { key: "all", label: "All students", icon: Users },
] as const;
type View = (typeof VIEWS)[number]["key"];

const TODAY_ORDER = { absent: 0, not_marked: 1, leave: 2, late: 3, upcoming: 4, present: 5, no_class: 6 } as const;

export default async function StudentReportPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; batch?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const view: View = (VIEWS.find((v) => v.key === sp.view)?.key ?? "attention") as View;
  const supabase = await createClient();
  const report = await loadStudentReport(supabase).catch((e) => { console.error("[student-report]", e); return null; });

  if (!report) {
    return (
      <>
        <PageHeader title="Student report" />
        <Card><CardBody><EmptyState icon={AlertTriangle} title="The student report could not be loaded" description="If this is the first time, the database update for this page may not be applied yet. Run the new migration in Supabase, then refresh." /></CardBody></Card>
      </>
    );
  }

  const { entries, counts, today } = report;
  const q = (sp.q ?? "").trim().toLowerCase();
  const batches = [...new Set(entries.flatMap((e) => (e.row.batch_codes ?? "").split(", ").filter(Boolean)))].sort();
  const batch = batches.includes(sp.batch ?? "") ? sp.batch! : "";
  const filtered = entries.filter((e) =>
    (!batch || (e.row.batch_codes ?? "").split(", ").includes(batch)) &&
    (!q || e.row.full_name.toLowerCase().includes(q) || (e.row.student_code ?? "").toLowerCase().includes(q) || (e.row.phone ?? "").includes(q)));

  const byUrgency = (a: ReportEntry, b: ReportEntry) => b.urgency - a.urgency || a.row.full_name.localeCompare(b.row.full_name);
  const lists: Record<View, ReportEntry[]> = {
    attention: filtered.filter((e) => e.next).sort(byUrgency),
    today: [...filtered].sort((a, b) => TODAY_ORDER[a.row.today_status] - TODAY_ORDER[b.row.today_status] || a.row.full_name.localeCompare(b.row.full_name)),
    leave: filtered.filter((e) => e.row.pending_leave_id || e.row.leave_until || e.row.next_leave_from)
      .sort((a, b) => Number(!!b.row.pending_leave_id) - Number(!!a.row.pending_leave_id) || (a.row.leave_until ?? a.row.next_leave_from ?? "").localeCompare(b.row.leave_until ?? b.row.next_leave_from ?? "")),
    message: filtered.filter((e) => needsMessage(e.reasons)).sort(byUrgency),
    followups: filtered.filter((e) => e.row.followup_id).sort((a, b) => (a.row.followup_on ?? "9999").localeCompare(b.row.followup_on ?? "9999")),
    all: filtered,
  };
  const list = lists[view];

  // Notes history for the students on screen (newest first).
  const ids = list.slice(0, 300).map((e) => e.row.student_id);
  const { data: noteRows } = ids.length
    ? await supabase.from("student_followups").select("id, student_id, note, follow_up_on, status, created_at, profiles!student_followups_created_by_fkey(full_name)")
        .in("student_id", ids).order("created_at", { ascending: false }).limit(1000)
    : { data: [] };
  const notes = new Map<string, FollowupNote[]>();
  for (const n of noteRows ?? []) {
    const by = (n.profiles as { full_name: string | null } | null)?.full_name ?? null;
    notes.set(n.student_id, [...(notes.get(n.student_id) ?? []), { id: n.id, note: n.note, follow_up_on: n.follow_up_on, status: n.status, created_at: n.created_at, by }]);
  }

  const href = (v: View) => `/admin/student-report?${new URLSearchParams({ view: v, ...(sp.q ? { q: sp.q } : {}), ...(batch ? { batch } : {}) })}`;
  const empty: Record<View, string> = {
    attention: "Nothing needs action right now.", today: "No students match.", leave: "Nobody is on leave and no leave is waiting.",
    message: "No student needs a message right now.", followups: "No open follow-ups. Add one with the Notes button on any student.", all: "No students match.",
  };

  return (
    <>
      <PageHeader
        title="Student report"
        description={`${formatDate(today, { weekday: "long", day: "numeric", month: "long" })} · who came, who is on leave, whose leave needs approval, whom to message and what to do next.`}
        actions={<Button asChild variant="outline"><a href="/api/export/student-report?format=xlsx" download><Download /> Download Excel</a></Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Absent today" icon={UserX} tone={counts.absent ? "red" : "green"} value={counts.absent} hint={counts.notMarked ? `${counts.notMarked} not marked yet` : "All marked"} href={href("today")} />
        <StatCard label="Present today" icon={CalendarCheck} tone="green" value={counts.present} hint={`${counts.noClass} with no class now`} href={href("today")} />
        <StatCard label="On leave" icon={Plane} tone="violet" value={counts.leave} hint={counts.pendingLeave ? `${counts.pendingLeave} waiting for approval` : "No leave waiting"} href={href("leave")} />
        <StatCard label="Needs action" icon={AlertTriangle} tone={counts.attention ? "amber" : "green"} value={counts.attention} hint={`of ${counts.students} active students`} href={href("attention")} />
        <StatCard label="Follow-ups due" icon={NotebookPen} tone={counts.followupsDue ? "amber" : "brand"} value={counts.followupsDue} hint="Today or overdue" href={href("followups")} />
      </div>

      <Card>
        <nav className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2" aria-label="Report views">
          {VIEWS.map((v) => (
            <Link key={v.key} href={href(v.key)} aria-current={v.key === view ? "page" : undefined}
              className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2.5 text-sm font-medium",
                v.key === view ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-ink")}>
              <v.icon className="size-4" aria-hidden /> {v.label}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", v.key === view ? "bg-brand-50" : "bg-slate-100")}>{lists[v.key].length}</span>
            </Link>
          ))}
        </nav>
        <form method="get" className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <input type="hidden" name="view" value={view} />
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={sp.q} placeholder="Search name, ID or phone…" className="pl-9" aria-label="Search" />
          </div>
          <Select name="batch" defaultValue={batch} aria-label="Batch" className="w-auto min-w-[150px]">
            <option value="">Batch: All</option>
            {batches.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <Button type="submit" variant="outline">Apply</Button>
        </form>
        <CardBody className="bg-canvas/40">
          {view === "leave" && <LeaveSummary entries={list} today={today} />}
          {!list.length ? <EmptyState icon={CalendarX2} title={empty[view]} /> : (
            <ul className="space-y-3">
              {list.slice(0, 300).map((e) => <StudentReportCard key={e.row.student_id} entry={e} notes={notes.get(e.row.student_id) ?? []} today={today} />)}
            </ul>
          )}
          {list.length > 300 && <p className="mt-3 text-center text-xs text-muted">Showing the first 300. Use search or the batch filter, or download Excel for everyone.</p>}
        </CardBody>
      </Card>
    </>
  );
}

function LeaveSummary({ entries, today }: { entries: ReportEntry[]; today: string }) {
  const pending = entries.filter((e) => e.row.pending_leave_id).length;
  const now = entries.filter((e) => e.row.leave_until).length;
  const next = entries.filter((e) => !e.row.leave_until && e.row.next_leave_from).length;
  if (!entries.length) return null;
  return (
    <CardHeader className="mb-3 rounded-xl border border-line bg-white" title={`${pending} waiting for approval · ${now} on leave today · ${next} upcoming`}
      description={`Approving a leave marks the student's classes in those dates as leave (excused). Today is ${formatDate(today)}.`} />
  );
}
