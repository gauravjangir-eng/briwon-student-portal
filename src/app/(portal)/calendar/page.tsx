import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody } from "@/components/ui/card";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { academyDay, monthGrid, shiftMonth } from "@/lib/erp-validation";
import { cn, formatTime, todayInAcademy } from "@/lib/utils";

export const metadata = { title: "Calendar" };

type SP = { month?: string; batch?: string };
type Item = { id: string; day: string; label: string; time?: string; tone: "class" | "cancelled" | "holiday" | "event"; href?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireViewer();
  const sp = await searchParams;
  const supabase = await createClient();
  const today = todayInAcademy();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const days = monthGrid(month);
  const from = new Date(`${days[0]}T00:00:00+05:30`).toISOString();
  const to = new Date(`${days[41]}T23:59:59+05:30`).toISOString();
  const staff = user.role !== "student";
  const [batches, scope] = await Promise.all([staff ? batchOptions(supabase, user) : Promise.resolve([]), previewScope(user)]);
  const inScope = scope ? `batch_id.is.null,batch_id.in.(${scope.batchIds.join(",")})` : null; // admin preview: their batches only

  let sq = supabase.from("class_sessions").select("id, title, starts_at, ends_at, status, location, batches(code)").gte("starts_at", from).lte("starts_at", to).order("starts_at").limit(1000);
  if (sp.batch) sq = sq.eq("batch_id", sp.batch);
  else if (user.role === "trainer") sq = sq.in("batch_id", batches.map((b) => b.id).concat("00000000-0000-0000-0000-000000000000"));
  if (scope) sq = sq.in("batch_id", scope.batchIds);
  let hq = supabase.from("holidays").select("id, holiday_date, name, batch_id, batches(code)").gte("holiday_date", days[0]!).lte("holiday_date", days[41]!);
  if (sp.batch) hq = hq.or(`batch_id.is.null,batch_id.eq.${sp.batch}`);
  if (inScope) hq = hq.or(inScope);
  let evq = supabase.from("academy_events").select("id, title, kind, starts_at, status").neq("status", "draft").gte("starts_at", from).lte("starts_at", to).order("starts_at");
  if (inScope) evq = evq.or(inScope);
  const [{ data: sessions }, { data: holidays }, { data: events }] = await Promise.all([
    sq, hq, evq,
  ]);

  const items: Item[] = [
    ...(holidays ?? []).map((h) => ({ id: `h${h.id}`, day: h.holiday_date, label: `${h.name}${h.batches ? ` (${h.batches.code})` : ""}`, tone: "holiday" as const })),
    ...(events ?? []).map((e) => ({ id: `e${e.id}`, day: academyDay(e.starts_at), label: `${e.status === "cancelled" ? "Cancelled: " : ""}${e.title}`, time: formatTime(e.starts_at), tone: e.status === "cancelled" ? "cancelled" as const : "event" as const, href: "/events" })),
    ...(sessions ?? []).map((s) => ({
      id: s.id, day: academyDay(s.starts_at), label: `${s.batches?.code ?? ""} ${s.title}${s.location ? ` · ${s.location}` : ""}`, time: `${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`,
      tone: s.status === "cancelled" ? "cancelled" as const : "class" as const, href: staff ? `/academics/sessions/${s.id}` : "/student/timetable",
    })),
  ];
  const byDay = new Map<string, Item[]>();
  for (const i of items) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);
  const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const q = (m: string) => `/calendar?month=${m}${sp.batch ? `&batch=${sp.batch}` : ""}`;
  const tones: Record<Item["tone"], string> = {
    class: "bg-brand-50 text-brand-800", cancelled: "bg-red-50 text-red-700 line-through", holiday: "bg-amber-100 text-amber-900", event: "bg-violet-50 text-violet-800",
  };

  return (
    <>
      <PageHeader title="Calendar" description={staff ? "Classes, holidays and events. Open a class to mark attendance." : "Your classes, holidays and academy events."} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Link href={q(shiftMonth(month, -1))} aria-label="Previous month" className="rounded-lg border border-line p-2 hover:bg-brand-50"><ChevronLeft className="size-4" /></Link>
            <h2 className="min-w-40 text-center text-lg font-bold">{monthLabel}</h2>
            <Link href={q(shiftMonth(month, 1))} aria-label="Next month" className="rounded-lg border border-line p-2 hover:bg-brand-50"><ChevronRight className="size-4" /></Link>
            {month !== today.slice(0, 7) && <Link href={q(today.slice(0, 7))} className="text-sm font-semibold text-brand-700 hover:underline">Today</Link>}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded px-2 py-0.5 bg-brand-50 text-brand-800">Class</span>
            <span className="rounded px-2 py-0.5 bg-amber-100 text-amber-900">Holiday</span>
            <span className="rounded px-2 py-0.5 bg-violet-50 text-violet-800">Event</span>
            <span className="rounded px-2 py-0.5 bg-red-50 text-red-700 line-through">Cancelled</span>
          </div>
        </div>
        {staff && batches.length > 0 && <FilterBar values={sp} placeholder="(filter by batch)" filters={[{ name: "batch", label: "Batch", options: batches.map((b) => ({ value: b.id, label: b.code })) }]} extra={<input type="hidden" name="month" value={month} />} />}
        {/* Desktop / tablet: month grid */}
        <div className="hidden md:block">
          <div className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold text-muted">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <div key={d} className={cn("min-h-28 border-b border-r border-line p-1.5", d.slice(0, 7) !== month && "bg-slate-50 text-muted", d === today && "ring-2 ring-inset ring-brand-400")}>
                  <p className="mb-1 text-xs font-semibold">{Number(d.slice(8))}</p>
                  <ul className="space-y-1">
                    {list.slice(0, 4).map((i) => (
                      <li key={i.id} className={cn("truncate rounded px-1.5 py-0.5 text-[11px]", tones[i.tone])} title={`${i.time ?? ""} ${i.label}`}>
                        {i.href ? <Link href={i.href} className="hover:underline">{i.time && <b>{i.time.split("–")[0]} </b>}{i.label}</Link> : <>{i.label}</>}
                      </li>
                    ))}
                    {list.length > 4 && <li className="text-[11px] text-muted">+{list.length - 4} more</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
        {/* Mobile: agenda list of this month */}
        <CardBody className="md:hidden">
          {days.filter((d) => d.slice(0, 7) === month && byDay.has(d)).length === 0 ? <p className="py-6 text-center text-sm text-muted"><CalendarDays className="mx-auto mb-2 size-6" />Nothing scheduled this month.</p> : (
            <ul className="space-y-3">
              {days.filter((d) => d.slice(0, 7) === month && byDay.has(d)).map((d) => (
                <li key={d}>
                  <p className={cn("text-sm font-bold", d === today && "text-brand-700")}>{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</p>
                  <ul className="mt-1 space-y-1">
                    {byDay.get(d)!.map((i) => (
                      <li key={i.id} className={cn("rounded-lg px-3 py-2 text-sm", tones[i.tone])}>
                        {i.href ? <Link href={i.href}>{i.time && <b>{i.time} </b>}{i.label}</Link> : i.label}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <div className="mt-4"><InfoNote>Times are academy time (IST). Session reminders arrive in your notifications about an hour before class.</InfoNote></div>
    </>
  );
}
