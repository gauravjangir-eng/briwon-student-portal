import Link from "next/link";
import { Suspense, cache } from "react";
import {
  ArrowRight, ArrowUpRight, Award, BookOpen, Briefcase, CalendarCheck, CalendarClock, CheckCircle2, ClipboardCheck, ClipboardList,
  GraduationCap, History, Layers, MapPin, Plane, ShieldAlert, UserCheck, UserPlus, UserX, Users, UserSquare2, Video, Wallet, type LucideIcon,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  loadAdmissions, loadAlerts as loadAlertsUncached, loadAssignmentCompletion, loadAttendance, loadFees, loadKpis as loadKpisUncached, loadProgress, loadRecentActivity, loadUpcomingSessions,
} from "@/lib/dashboard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, Progress } from "@/components/ui/misc";
import { DonutChart, SimpleBarChart, TrendChart } from "@/components/charts-lazy";
import { ACADEMY_TZ, cn, formatCurrency, formatDate, formatTime, humanize } from "@/lib/utils";
import { loadStudentReport } from "@/lib/student-report";
import { leaveDaysLeft } from "@/lib/student-report-rules";
import { ContactButtons } from "@/components/student-report";
import { RunAlertsButton } from "./run-alerts";
import { SectionError } from "./dashboard-ui";

export const metadata = { title: "Admin dashboard" };

type DB = Awaited<ReturnType<typeof createClient>>;

// The welcome line, the number cards and the "waiting for you" panel use the same numbers: load them
// once per page view instead of two times each (18 fewer database calls on every dashboard load).
const loadKpis = cache((supabase: DB) => loadKpisUncached(supabase));
const loadAlerts = cache((supabase: DB) => loadAlertsUncached(supabase));

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: ACADEMY_TZ }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default async function AdminDashboard() {
  const me = await requireRole("admin");
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: ACADEMY_TZ }).format(new Date());
  // A profile whose name was never set holds the email: greet with the part before "@".
  const firstName = (me.fullName.split(/\s+/)[0] ?? "").split("@")[0] || "Admin";

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <section className="relative overflow-hidden rounded-2xl bg-brand-900 px-6 py-6 text-white shadow-card sm:px-8 sm:py-7">
        <div className="grid-pattern pointer-events-none absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0 max-w-2xl">
            <p className="text-sm font-medium text-brand-200">{today}</p>
            <h1 className="mt-1 break-words text-2xl font-bold text-white sm:text-[1.75rem]">{greeting()}, {firstName}</h1>
            <Suspense fallback={<p className="mt-2 h-5 w-80 max-w-full animate-pulse rounded bg-white/10" />}>
              <Overview supabase={supabase} />
            </Suspense>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <QuickAction href="/admin/students/new" icon={UserPlus} primary>Add Student</QuickAction>
            <QuickAction href="/admin/batches?new=1" icon={Layers}>Create Batch</QuickAction>
            <QuickAction href="/academics/assignments?new=1" icon={ClipboardList}>Assign Task</QuickAction>
            <QuickAction href="/academics/sessions" icon={CalendarCheck}>Manage Attendance</QuickAction>
            <QuickAction href="/admin/reports/daily" icon={CalendarClock}>Daily Report</QuickAction>
            <QuickAction href="/admin/fees" icon={Wallet}>Fees</QuickAction>
          </div>
        </div>
      </section>

      {/* Who did not come today, who is on leave and until when: first thing the admin sees. */}
      <Suspense fallback={<PanelSkeleton />}><AbsentTodayPanel supabase={supabase} /></Suspense>

      {!me.hasMfa && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ShieldAlert className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">Protect this admin account with two-step sign-in.</span>
          <Link href="/account" className="font-semibold underline underline-offset-2">Set it up</Link>
        </div>
      )}

      <Suspense fallback={<KpiSkeleton />}><KpiRow supabase={supabase} /></Suspense>

      <div className="grid gap-6 xl:grid-cols-3">
        <Suspense fallback={<PanelSkeleton className="xl:col-span-2" />}><AdmissionsPanel supabase={supabase} /></Suspense>
        <Suspense fallback={<PanelSkeleton className="order-first xl:order-none" />}><AlertsPanel supabase={supabase} /></Suspense>
      </div>

      <Suspense fallback={null}><LowPointsPanel supabase={supabase} /></Suspense>

      <div className="grid gap-6 xl:grid-cols-3">
        <Suspense fallback={<PanelSkeleton className="xl:col-span-2" />}><AttendancePanel supabase={supabase} /></Suspense>
        <Suspense fallback={<PanelSkeleton />}><FeesPanel supabase={supabase} /></Suspense>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<PanelSkeleton />}><AssignmentsPanel supabase={supabase} /></Suspense>
        <Suspense fallback={<PanelSkeleton />}><ProgressPanel supabase={supabase} /></Suspense>
        <Suspense fallback={<PanelSkeleton className="md:col-span-2 xl:col-span-1" />}><CertificatesPanel supabase={supabase} /></Suspense>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Suspense fallback={<PanelSkeleton className="xl:col-span-2" />}><SessionsPanel supabase={supabase} /></Suspense>
        <Suspense fallback={<PanelSkeleton />}><ActivityPanel supabase={supabase} /></Suspense>
      </div>

      <Suspense fallback={<PanelSkeleton />}><OutcomesPanel supabase={supabase} /></Suspense>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-4 shadow-card">
        <div>
          <p className="text-sm font-semibold text-ink">Daily alerts & reminders</p>
          <p className="text-xs text-muted">Sends attendance warnings, deadline reminders and low-performance alerts now. They also run automatically every day at 7:00 AM IST.</p>
        </div>
        <RunAlertsButton />
      </div>
    </div>
  );
}

/* ---------- building blocks ---------- */

function QuickAction({ href, icon: Icon, children, primary }: { href: string; icon: LucideIcon; children: React.ReactNode; primary?: boolean }) {
  return (
    <Link href={href} className={cn(
      "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 text-[13px] sm:px-4 sm:text-sm font-semibold transition-colors focus-visible:outline-white",
      primary ? "bg-white text-brand-800 hover:bg-brand-50" : "border border-white/20 bg-white/[0.06] text-white hover:bg-white/[0.12]",
    )}>
      <Icon className="hidden size-4 sm:block" aria-hidden /> {children}
    </Link>
  );
}

function Panel({ title, description, action, children, className, bodyClassName }: { title: string; description?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader title={title} description={description} action={action} />
      <CardBody className={cn("flex-1", bodyClassName)}>{children}</CardBody>
    </Card>
  );
}

function PanelLink({ href, children = "View all" }: { href: string; children?: React.ReactNode }) {
  return <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700 hover:underline">{children}<ArrowRight className="size-3.5" aria-hidden /></Link>;
}

function ActionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 text-sm font-semibold text-white hover:bg-brand-800">{children}</Link>;
}

function PanelSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-2xl border border-line bg-white shadow-card", className)} role="status" aria-label="Loading">
      <div className="border-b border-line px-5 py-4"><div className="h-4 w-40 rounded bg-slate-200" /><div className="mt-2 h-3 w-56 rounded bg-slate-100" /></div>
      <div className="p-5"><div className="h-52 rounded-xl bg-slate-100" /></div>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6" role="status" aria-label="Loading">
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[118px] animate-pulse rounded-2xl border border-line bg-white" />)}
    </div>
  );
}

async function safe<T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false }> {
  try { return { ok: true, data: await fn() }; } catch (e) { console.error("[dashboard]", e); return { ok: false }; }
}

/* ---------- sections ---------- */

async function Overview({ supabase }: { supabase: DB }) {
  const [k, alerts] = await Promise.all([safe(() => loadKpis(supabase)), safe(() => loadAlerts(supabase))]);
  if (!k.ok) return <p className="mt-2 text-sm text-brand-100">Here is what is happening at Briwon Academy today.</p>;
  const pending = alerts.ok ? alerts.data.reduce((s, a) => s + a.count, 0) : 0;
  if (k.data.totalStudents === 0) return <p className="mt-2 text-sm text-brand-100">Your academy is set up. Add your first course, batch and student to see live numbers here.</p>;
  return (
    <p className="mt-2 text-sm leading-relaxed text-brand-100">
      {k.data.activeStudents} active student{k.data.activeStudents === 1 ? "" : "s"} across {k.data.runningBatches} running batch{k.data.runningBatches === 1 ? "" : "es"}, taught by {k.data.activeTrainers} trainer{k.data.activeTrainers === 1 ? "" : "s"}.
      {" "}{pending ? <>There {pending === 1 ? "is" : "are"} <span className="font-semibold text-white">{pending} item{pending === 1 ? "" : "s"}</span> waiting for you.</> : "Nothing is waiting for your approval."}
    </p>
  );
}

async function KpiRow({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadKpis(supabase));
  if (!r.ok) return <Card><SectionError what="the key numbers" /></Card>;
  const k = r.data;
  const reviews = k.pendingAssignmentReviews + k.pendingProjectReviews;
  const cards: { label: string; value: number; hint: string; icon: LucideIcon; href: string; tone: string }[] = [
    { label: "Total Students", value: k.totalStudents, hint: "Not archived", icon: Users, href: "/students", tone: "bg-brand-50 text-brand-700" },
    { label: "Active Students", value: k.activeStudents, hint: k.totalStudents ? `${Math.round((k.activeStudents * 100) / k.totalStudents)}% of all students` : "No students yet", icon: UserCheck, href: "/students?status=active", tone: "bg-emerald-50 text-emerald-700" },
    { label: "Active Trainers", value: k.activeTrainers, hint: "Trainers & mentors", icon: UserSquare2, href: "/admin/trainers", tone: "bg-sky-50 text-sky-700" },
    { label: "Active Courses", value: k.activeCourses, hint: "In the catalogue", icon: BookOpen, href: "/admin/courses", tone: "bg-indigo-50 text-indigo-700" },
    { label: "Running Batches", value: k.runningBatches, hint: "Status: active", icon: Layers, href: "/admin/batches?status=active", tone: "bg-brand-50 text-brand-700" },
    { label: "Pending Reviews", value: reviews, hint: `${k.pendingAssignmentReviews} assignments · ${k.pendingProjectReviews} projects`, icon: ClipboardCheck, href: "/academics/assignments", tone: reviews ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
      {cards.map((c) => (
        <Link key={c.label} href={c.href} className="group rounded-2xl border border-line bg-white p-3.5 shadow-card transition hover:border-brand-200 hover:shadow-md sm:p-5">
          <div className="flex items-center justify-between">
            <span className={cn("grid size-9 place-items-center rounded-xl", c.tone)}><c.icon className="size-[18px]" aria-hidden /></span>
            <ArrowUpRight className="size-4 text-slate-300 transition group-hover:text-brand-500" aria-hidden />
          </div>
          <p className="mt-2.5 font-display text-2xl font-bold leading-none text-ink tabular-nums sm:mt-3 sm:text-[1.65rem]">{c.value.toLocaleString("en-IN")}</p>
          <p className="mt-1.5 text-[13px] font-semibold text-ink">{c.label}</p>
          <p className="mt-0.5 truncate text-xs text-muted">{c.hint}</p>
        </Link>
      ))}
    </div>
  );
}

async function AdmissionsPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadAdmissions(supabase));
  const title = "Student admissions";
  if (!r.ok) return <Panel title={title} className="xl:col-span-2"><SectionError what="admissions" /></Panel>;
  const a = r.data;
  return (
    <Panel title={title} description="New admissions per month, last 12 months" className="xl:col-span-2" action={<PanelLink href="/students">Students</PanelLink>}>
      {a.total === 0 ? (
        <EmptyState icon={GraduationCap} title="No admissions in the last 12 months" description="Admissions appear here as soon as you add students."
          action={<ActionLink href="/admin/students/new"><UserPlus className="size-4" /> Add your first student</ActionLink>} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
            <div><p className="text-xs text-muted">This month</p><p className="font-display text-2xl font-bold tabular-nums">{a.thisMonth}</p></div>
            <div><p className="text-xs text-muted">Last month</p><p className="font-display text-2xl font-bold tabular-nums">{a.lastMonth}</p></div>
            <div><p className="text-xs text-muted">12 months</p><p className="font-display text-2xl font-bold tabular-nums">{a.total}</p></div>
          </div>
          <TrendChart data={a.series} name="Admissions" height={220} />
        </>
      )}
    </Panel>
  );
}

async function AlertsPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadAlerts(supabase));
  const title = "Pending approvals & alerts";
  if (!r.ok) return <Panel title={title} className="order-first xl:order-none"><SectionError what="approvals" /></Panel>;
  const tones = { red: "bg-red-50 text-red-700", amber: "bg-amber-50 text-amber-800", blue: "bg-brand-50 text-brand-700" };
  return (
    <Panel title={title} description="Work waiting for an admin" className="order-first xl:order-none" bodyClassName="p-3">
      {r.data.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="size-6" aria-hidden /></span>
          <p className="mt-3 font-semibold text-ink">All caught up</p>
          <p className="mt-1 max-w-xs text-sm text-muted">No approvals, reviews, overdue fees or follow-ups are waiting.</p>
        </div>
      ) : (
        <ul className="space-y-1">
          {r.data.map((a) => (
            <li key={a.key}>
              <Link href={a.href} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-canvas">
                <span className={cn("grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-bold tabular-nums", tones[a.tone])}>{a.count}</span>
                <span className="flex-1 text-sm text-ink">{a.label.replace("(s)", a.count === 1 ? "" : "s")}</span>
                <ArrowRight className="size-4 text-slate-300 group-hover:text-brand-500" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Students below the low points mark (Settings → Points alerts), admitted 7+ days ago. Hidden when there are none. */
async function AbsentTodayPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadStudentReport(supabase));
  if (!r.ok) return null; // the report migration is not applied yet: the rest of the dashboard still works
  const { entries, counts, today } = r.data;
  const absent = entries.filter((e) => e.row.today_status === "absent").sort((a, b) => b.row.absent_streak - a.row.absent_streak || a.row.full_name.localeCompare(b.row.full_name));
  const notMarked = entries.filter((e) => e.row.today_status === "not_marked");
  const onLeave = entries.filter((e) => e.row.leave_until).sort((a, b) => a.row.leave_until!.localeCompare(b.row.leave_until!));
  const hadClass = entries.some((e) => !["no_class", "leave"].includes(e.row.today_status));
  const alert = absent.length > 0 || notMarked.length > 0;
  const title = !hadClass && !onLeave.length ? "No classes today" : absent.length ? `${absent.length} student${absent.length === 1 ? "" : "s"} did not come today` : notMarked.length ? "Attendance not fully marked yet" : "Everyone with a class today came";
  return (
    <section id="absent-today" data-testid="absent-today" className={cn("scroll-mt-20 overflow-hidden rounded-2xl border bg-white shadow-card", absent.length ? "border-red-200" : alert ? "border-amber-200" : "border-line")}>
      <div className={cn("flex flex-wrap items-center gap-3 px-5 py-4", absent.length ? "bg-red-50" : alert ? "bg-amber-50" : "bg-emerald-50/60")}>
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", absent.length ? "bg-red-100 text-red-700" : alert ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700")}>
          <UserX className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-ink">{title}</h2>
          <p className="text-sm text-muted">
            {counts.present} present · <b className={absent.length ? "text-red-700" : ""}>{counts.absent} absent</b> · {counts.notMarked} not marked yet · {counts.leave} on leave
            {counts.pendingLeave ? <> · <Link href="/admin/student-report?view=leave" className="font-semibold text-violet-700 underline underline-offset-2">{counts.pendingLeave} leave to approve</Link></> : null}
          </p>
        </div>
        <ActionLink href="/admin/student-report">Open Student Report</ActionLink>
      </div>
      {(absent.length > 0 || onLeave.length > 0 || notMarked.length > 0) && (
        <div className="grid gap-px bg-line lg:grid-cols-2">
          <div className="bg-white p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-red-700">Absent today ({absent.length})</p>
            {!absent.length ? <p className="text-sm text-muted">Nobody marked absent{notMarked.length ? " so far" : ""}.</p> : (
              <ul className="divide-y divide-line">
                {absent.slice(0, 8).map((e) => (
                  <li key={e.row.student_id} className="flex flex-wrap items-center gap-2 py-2">
                    <div className="min-w-0 flex-1 basis-40">
                      <Link href={`/students/${e.row.student_id}`} className="block truncate text-sm font-medium text-ink hover:underline">{e.row.full_name}</Link>
                      <p className="truncate text-xs text-muted">{e.row.batch_codes}{e.row.today_starts_at ? ` · ${formatTime(e.row.today_starts_at)}` : ""}{e.row.absent_streak >= 2 ? <span className="font-semibold text-red-700"> · {e.row.absent_streak} classes in a row</span> : null}</p>
                    </div>
                    <ContactButtons entry={e} compact />
                  </li>
                ))}
              </ul>
            )}
            {absent.length > 8 && <PanelLink href="/admin/student-report?view=today">All {absent.length} absent students</PanelLink>}
            {notMarked.length > 0 && (
              <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
                <b>Not marked yet ({notMarked.length}):</b> {notMarked.slice(0, 6).map((e) => e.row.full_name).join(", ")}{notMarked.length > 6 ? ` +${notMarked.length - 6} more` : ""}. Their class has started but no attendance is saved.
              </p>
            )}
          </div>
          <div className="bg-white p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-700">On leave ({onLeave.length})</p>
            {!onLeave.length ? <p className="text-sm text-muted">Nobody is on leave today.</p> : (
              <ul className="divide-y divide-line">
                {onLeave.slice(0, 8).map((e) => {
                  const left = leaveDaysLeft(today, e.row.leave_until!);
                  return (
                    <li key={e.row.student_id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <Link href={`/students/${e.row.student_id}`} className="block truncate text-sm font-medium text-ink hover:underline">{e.row.full_name}</Link>
                        <p className="truncate text-xs text-muted">{e.row.batch_codes}{e.row.leave_reason ? ` · ${e.row.leave_reason}` : ""}</p>
                      </div>
                      <div className="text-right text-xs">
                        <p className="font-semibold text-violet-700">until {formatDate(e.row.leave_until, { day: "numeric", month: "short" })}</p>
                        <p className="text-muted">{left} day{left === 1 ? "" : "s"} left</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {onLeave.length > 8 && <PanelLink href="/admin/student-report?view=leave">All {onLeave.length} on leave</PanelLink>}
          </div>
        </div>
      )}
    </section>
  );
}

async function LowPointsPanel({ supabase }: { supabase: DB }) {
  const { data, error } = await supabase.rpc("low_points_students", { p_limit: 12 });
  if (error || !data?.length) return null;
  return (
    <section id="low-points" className="scroll-mt-20">
      <Panel title="Students with low points" description="They need attention: talk to them about attendance and submissions." action={<PanelLink href="/admin/points">Points</PanelLink>} bodyClassName="p-3">
        <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((s) => (
            <li key={s.student_id}>
              <Link href={`/students/${s.student_id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-canvas">
                <span className={cn("grid h-8 min-w-10 place-items-center rounded-lg px-2 text-sm font-bold tabular-nums", s.balance < 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800")}>{s.balance}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-ink">{s.full_name}</span><span className="block font-mono text-xs text-muted">{s.student_code}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}

async function AttendancePanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadAttendance(supabase));
  const title = "Attendance trend";
  if (!r.ok) return <Panel title={title} className="xl:col-span-2"><SectionError what="attendance" /></Panel>;
  const a = r.data;
  return (
    <Panel title={title} description="Weekly attendance rate (present + late), last 8 weeks" className="xl:col-span-2" action={<PanelLink href="/academics/sessions">Sessions</PanelLink>}>
      {!a.hasData ? (
        <EmptyState icon={CalendarCheck} title="No attendance marked yet" description="Attendance appears once students check in or a trainer marks a session register."
          action={<ActionLink href="/academics/sessions">Open sessions</ActionLink>} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_220px]">
          <TrendChart data={a.series} name="Attendance" unit="%" max={100} height={230} />
          <div className="space-y-3 lg:border-l lg:border-line lg:pl-6">
            <div><p className="text-xs text-muted">Last 30 days</p><p className="font-display text-3xl font-bold tabular-nums">{a.rate30 === null ? "—" : `${a.rate30}%`}</p><p className="text-xs text-muted">{a.total30} attendance marks</p></div>
            <ul className="space-y-1.5 text-sm">
              {[["present", "Present", "bg-emerald-500"], ["late", "Late", "bg-amber-500"], ["absent", "Absent", "bg-red-500"], ["excused", "Excused", "bg-slate-400"]].map(([k, l, c]) => (
                <li key={k} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-muted"><span className={cn("size-2 rounded-full", c)} aria-hidden />{l}</span>
                  <span className="font-semibold tabular-nums text-ink">{a.last30[k!] ?? 0}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

async function FeesPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadFees(supabase));
  const title = "Fee collection";
  if (!r.ok) return <Panel title={title}><SectionError what="fees" /></Panel>;
  const f = r.data;
  const pctCollected = f.billed ? Math.round((f.collected * 100) / f.billed) : 0;
  return (
    <Panel title={title} description={f.records ? `${formatCurrency(f.collected)} of ${formatCurrency(f.billed)} collected` : "Billed, collected and outstanding"} action={<PanelLink href="/admin/fees">Fees</PanelLink>}>
      {!f.records ? (
        <EmptyState icon={Wallet} title="No fee records yet" description="A fee record is created when you admit a student or enroll them in a batch."
          action={<ActionLink href="/admin/students/new"><UserPlus className="size-4" /> Add a student</ActionLink>} />
      ) : (
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="text-muted">Collected</span><span className="font-semibold tabular-nums">{pctCollected}%</span></div>
            <Progress value={pctCollected} tone="green" />
          </div>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div><dt className="text-xs text-muted">Collected</dt><dd className="font-semibold tabular-nums">{formatCurrency(f.collected)}</dd></div>
            <div><dt className="text-xs text-muted">Outstanding</dt><dd className="font-semibold tabular-nums text-red-600">{formatCurrency(f.outstanding)}</dd></div>
            <div><dt className="text-xs text-muted">Waived</dt><dd className="font-semibold tabular-nums">{formatCurrency(f.waived)}</dd></div>
          </dl>
          <div className="border-t border-line pt-3">
            <p className="mb-1 text-xs font-medium text-muted">Payments received per month</p>
            <SimpleBarChart height={140} data={f.monthly} color="#2f5d93" currency />
          </div>
          {!!f.byStatus.overdue && <Link href="/admin/fees?status=overdue" className="block rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100">{f.byStatus.overdue} overdue account{f.byStatus.overdue === 1 ? "" : "s"} →</Link>}
        </div>
      )}
    </Panel>
  );
}

async function AssignmentsPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadAssignmentCompletion(supabase));
  const title = "Assignment completion";
  if (!r.ok) return <Panel title={title}><SectionError what="assignments" /></Panel>;
  const a = r.data;
  return (
    <Panel title={title} description="Submissions for assignments past their deadline" action={<PanelLink href="/academics/assignments">Assignments</PanelLink>}>
      {a.rate === null ? (
        <EmptyState icon={ClipboardList} title="Nothing to measure yet" description={a.assignments ? "No students are enrolled in the batches of the assignments past their deadline." : "The rate appears after a published assignment passes its deadline."}
          action={<ActionLink href="/academics/assignments?new=1">Create an assignment</ActionLink>} />
      ) : (
        <div className="space-y-4">
          <p className="font-display text-4xl font-bold tabular-nums">{a.rate}%</p>
          <Progress value={a.rate} tone={a.rate >= 80 ? "green" : a.rate >= 50 ? "brand" : "amber"} />
          <p className="text-sm text-muted">{a.submitted} of {a.expected} expected submissions received across {a.assignments} assignment{a.assignments === 1 ? "" : "s"}.</p>
        </div>
      )}
    </Panel>
  );
}

async function ProgressPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadProgress(supabase));
  const title = "Student progress";
  if (!r.ok) return <Panel title={title}><SectionError what="student progress" /></Panel>;
  const p = r.data;
  return (
    <Panel title={title} description="Enrollments by stage" action={<PanelLink href="/admin/batches">Batches</PanelLink>}>
      {!p.enrollments ? (
        <EmptyState icon={Layers} title="No enrollments yet" description="Enroll students in a batch to follow their progress."
          action={<ActionLink href="/admin/students/new"><UserPlus className="size-4" /> Add a student</ActionLink>} />
      ) : (
        <DonutChart height={170} centerLabel={String(p.enrollments)} data={[
          { label: "Studying", value: p.enrollmentCounts.active ?? 0, color: "#2f5d93" },
          { label: "Completed", value: p.enrollmentCounts.completed ?? 0, color: "#10b981" },
          { label: "Transferred", value: p.enrollmentCounts.transferred ?? 0, color: "#82acdc" },
          { label: "Withdrawn", value: p.enrollmentCounts.withdrawn ?? 0, color: "#94a3b8" },
        ]} />
      )}
    </Panel>
  );
}

async function CertificatesPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadProgress(supabase));
  const title = "Certificates issued";
  if (!r.ok) return <Panel title={title} className="md:col-span-2 xl:col-span-1"><SectionError what="certificates" /></Panel>;
  const c = r.data.certCounts;
  const issued = c.approved ?? 0;
  return (
    <Panel title={title} description="Approved certificates, last 6 months" className="md:col-span-2 xl:col-span-1" action={<PanelLink href="/admin/certificates">Eligibility</PanelLink>}>
      {issued === 0 && !c.pending_approval ? (
        <EmptyState icon={Award} title="No certificates issued yet" description="Students become eligible after meeting all 8 rules. You approve each certificate."
          action={<ActionLink href="/admin/certificates">Check eligibility</ActionLink>} />
      ) : (
        <div className="space-y-3">
          <div className="flex gap-6">
            <div><p className="text-xs text-muted">Issued</p><p className="font-display text-2xl font-bold tabular-nums">{issued}</p></div>
            <div><p className="text-xs text-muted">Awaiting approval</p><p className="font-display text-2xl font-bold tabular-nums">{c.pending_approval ?? 0}</p></div>
            {!!c.revoked && <div><p className="text-xs text-muted">Revoked</p><p className="font-display text-2xl font-bold tabular-nums">{c.revoked}</p></div>}
          </div>
          <SimpleBarChart height={130} data={r.data.certMonthly} color="#2f5d93" />
        </div>
      )}
    </Panel>
  );
}

async function SessionsPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadUpcomingSessions(supabase));
  const title = "Upcoming sessions";
  if (!r.ok) return <Panel title={title} className="xl:col-span-2"><SectionError what="sessions" /></Panel>;
  const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: ACADEMY_TZ });
  return (
    <Panel title={title} description="Next scheduled classes" className="xl:col-span-2" bodyClassName="p-0" action={<PanelLink href="/academics/sessions">All sessions</PanelLink>}>
      {r.data.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No upcoming sessions" description="Schedule a session, or generate a timetable from a batch page."
          action={<ActionLink href="/academics/sessions">Schedule a session</ActionLink>} />
      ) : (
        <ul className="divide-y divide-line">
          {r.data.map((s) => (
            <li key={s.id}>
              <Link href={`/academics/sessions/${s.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-canvas">
                <div className="w-20 shrink-0 text-center">
                  <p className="text-xs font-semibold uppercase text-brand-600">{day.format(new Date(s.starts_at))}</p>
                  <p className="text-sm font-semibold tabular-nums text-ink">{formatTime(s.starts_at)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{s.title}</p>
                  <p className="flex flex-wrap items-center gap-x-3 truncate text-xs text-muted">
                    <span>{s.batches?.code}{s.trainers?.full_name ? ` · ${s.trainers.full_name}` : ""}</span>
                    {s.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3" aria-hidden />{s.location}</span>}
                    {s.meeting_url && <span className="inline-flex items-center gap-1"><Video className="size-3" aria-hidden />Online</span>}
                  </p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-slate-300" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const ACTION_VERB: Record<string, string> = { insert: "added", update: "updated", delete: "deleted", invite: "sent an invitation", password_reset_sent: "sent a password reset", setup_link: "created a setup link", mfa_reset: "reset two-step sign-in" };

async function ActivityPanel({ supabase }: { supabase: DB }) {
  const r = await safe(() => loadRecentActivity(supabase));
  const title = "Recent activity";
  if (!r.ok) return <Panel title={title}><SectionError what="activity" /></Panel>;
  const ago = (iso: string) => {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24); return `${d} day${d === 1 ? "" : "s"} ago`;
  };
  return (
    <Panel title={title} description="Latest changes from the audit log" action={<PanelLink href="/admin/audit">Audit log</PanelLink>}>
      {r.data.length === 0 ? <EmptyState icon={History} title="No activity yet" description="Changes to students, fees, attendance and more are listed here." /> : (
        <ol className="relative space-y-4 border-l border-line pl-5">
          {r.data.map((x) => (
            <li key={x.id} className="relative">
              <span className={cn("absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-white", x.action === "delete" ? "bg-red-500" : x.action === "insert" ? "bg-emerald-500" : "bg-brand-400")} aria-hidden />
              <p className="text-sm text-ink"><span className="font-semibold">{x.actor}</span> {ACTION_VERB[x.action] ?? humanize(x.action).toLowerCase()} {["insert", "update", "delete"].includes(x.action) ? <span className="text-muted">· {humanize(x.entity).toLowerCase()}</span> : null}</p>
              <p className="text-xs text-muted">{ago(x.created_at)}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

async function OutcomesPanel({ supabase }: { supabase: DB }) {
  const [placements, internships] = await Promise.all([supabase.from("placements").select("status"), supabase.from("internships").select("status")]);
  if (placements.error || internships.error) return <Panel title="Internship & placement"><SectionError what="internships and placements" /></Panel>;
  const count = (rows: { status: string }[]) => rows.reduce<Record<string, number>>((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
  const p = count(placements.data ?? []);
  const i = count(internships.data ?? []);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Placement pipeline" description="Students by placement stage" action={<PanelLink href="/admin/placements" />}>
        {!placements.data?.length ? <EmptyState icon={Briefcase} title="No placement records yet" description="Track applications, interviews and offers for students." action={<ActionLink href="/admin/placements">Open placements</ActionLink>} /> : (
          <SimpleBarChart height={200} data={["preparing", "applied", "interview_scheduled", "interviewed", "offer_received", "placed", "rejected"].map((s) => ({ label: ({ interview_scheduled: "Scheduled", offer_received: "Offer" } as Record<string, string>)[s] ?? humanize(s), value: p[s] ?? 0 }))} />
        )}
      </Panel>
      <Panel title="Internship progress" description="Internships by status" action={<PanelLink href="/academics/internships" />}>
        {!internships.data?.length ? <EmptyState icon={Plane} title="No internships yet" description="Add an internship to follow weekly reports and mentor feedback." action={<ActionLink href="/academics/internships">Open internships</ActionLink>} /> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([["planned", Layers], ["ongoing", Plane], ["completed", UserCheck], ["terminated", Briefcase]] as const).map(([s, Icon]) => (
              <div key={s} className="rounded-xl border border-line p-4">
                <Icon className="size-4 text-brand-500" aria-hidden />
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">{i[s] ?? 0}</p>
                <p className="text-xs text-muted">{humanize(s)}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
