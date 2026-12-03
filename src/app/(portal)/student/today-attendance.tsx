"use client";
import Link from "next/link";
import { useState } from "react";
import { CalendarCheck, CheckCircle2, Clock, MapPin, Wifi } from "lucide-react";
import { CheckInButton } from "./timetable/check-in";
import { cn, formatTime, humanize, pct } from "@/lib/utils";

export type TodaySession = {
  id: string; title: string; starts_at: string; ends_at: string; location: string | null; module: string | null;
  /** "open" = check-in is open now, "upcoming" = later today, "ended" = class is over, "cancelled" */
  window: "open" | "upcoming" | "ended" | "cancelled";
  opensAt: string;
  mine: { status: string; check_in_at: string | null } | null;
};

export type AttendanceTotals = { pct: number; present: number; late: number; absent: number; excused: number; total: number };

const STATUS_STYLE: Record<string, string> = {
  present: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  late: "bg-amber-100 text-amber-800 ring-amber-200",
  absent: "bg-red-100 text-red-800 ring-red-200",
  excused: "bg-sky-100 text-sky-800 ring-sky-200",
  not_marked: "bg-slate-100 text-slate-700 ring-slate-200",
};

/**
 * The first thing a student sees on their dashboard: today's class, their attendance status and
 * a big check-in button while check-in is open. The rules (time window, location / WiFi, one
 * check-in per class) are checked on the server and in the database, never here.
 */
export type RecentMark = { status: string; check_in_at: string | null; title: string; starts_at: string | null };

export function TodayAttendanceCard({ dateLabel, sessions, next, totals, needsLocation, wifiRequired, recent = [], className }: {
  dateLabel: string; sessions: TodaySession[]; next: { title: string; starts_at: string } | null;
  totals: AttendanceTotals | null; needsLocation: boolean; wifiRequired: boolean;
  /** Last few attendance records (newest first) */
  recent?: RecentMark[];
  className?: string;
}) {
  // Status saved in this visit, shown at once while the page refreshes.
  const [saved, setSaved] = useState<Record<string, { status: string; at: string }>>({});
  const live = sessions.filter((s) => s.window !== "cancelled");
  const focus = live.find((s) => s.window === "open" && !s.mine && !saved[s.id]) ?? live.find((s) => s.window === "open") ?? live.find((s) => s.window === "upcoming") ?? live.at(-1) ?? null;
  const mark = focus ? (saved[focus.id] ? { status: saved[focus.id]!.status, check_in_at: saved[focus.id]!.at } : focus.mine) : null;
  const label = mark ? humanize(mark.status) : "Not Marked";

  return (
    <section aria-labelledby="today-attendance" className={cn("mb-6 overflow-hidden rounded-2xl border-2 border-brand-200 bg-white shadow-sm", className)}>
      <div className="grid lg:grid-cols-[1fr_18rem]">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="today-attendance" className="flex items-center gap-2 text-lg font-bold text-ink sm:text-xl">
              <CalendarCheck className="size-6 text-brand-600" aria-hidden /> Mark Today&apos;s Attendance
            </h2>
            <span className="text-sm text-muted">{dateLabel}</span>
          </div>

          {!focus ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="font-semibold text-ink">No class scheduled today</p>
              <p className="mt-1 text-sm text-muted">Attendance is not available right now.{next ? <> Your next class: <b className="text-ink">{next.title}</b>, {formatDay(next.starts_at)} at {formatTime(next.starts_at)}.</> : ""}</p>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-base font-semibold text-ink">{focus.title}{focus.module && <span className="font-normal text-muted"> · {focus.module}</span>}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1"><Clock className="size-4" aria-hidden /> {formatTime(focus.starts_at)} – {formatTime(focus.ends_at)}</span>
                {focus.location && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden /> {focus.location}</span>}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1", STATUS_STYLE[mark?.status ?? "not_marked"] ?? STATUS_STYLE.not_marked)} role="status">
                  {mark && <CheckCircle2 className="size-4" aria-hidden />} {label}
                </span>
                {mark?.check_in_at && <span className="text-sm text-muted">Checked in at <b className="text-ink">{formatTime(mark.check_in_at)}</b></span>}
              </div>

              <div className="mt-4">
                {mark ? (
                  <p className="text-sm text-emerald-700">Your attendance for this class is saved. You don&apos;t need to mark it again.</p>
                ) : focus.window === "open" ? (
                  <div className="space-y-2">
                    <CheckInButton sessionId={focus.id} needsLocation={needsLocation} size="lg" label="Mark attendance" className="h-14 w-full text-base sm:w-auto sm:min-w-64"
                      onCheckedIn={(status) => setSaved((p) => ({ ...p, [focus.id]: { status, at: new Date().toISOString() } }))} />
                    <p className="text-xs text-muted">
                      {needsLocation && "Your location is read once when you tap, never tracked. "}
                      {wifiRequired && <span className="inline-flex items-center gap-1 font-medium text-ink"><Wifi className="size-3.5" aria-hidden /> Connect to the Briwon WiFi first.</span>}
                    </p>
                  </div>
                ) : focus.window === "upcoming" ? (
                  <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800">Check-in opens at <b>{formatTime(focus.opensAt)}</b>. Come back then to mark your attendance.</p>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-muted">Check-in for this class is closed. If this is wrong, <Link href="/student/attendance" className="font-medium text-brand-700 underline">request a correction</Link>.</p>
                )}
              </div>

              {live.length > 1 && (
                <ul className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
                  {live.filter((s) => s.id !== focus.id).map((s) => {
                    const m = saved[s.id] ? { status: saved[s.id]!.status } : s.mine;
                    return <li key={s.id} className="flex justify-between gap-2"><span>{s.title} · {formatTime(s.starts_at)}</span><span className="text-muted">{m ? humanize(m.status) : s.window === "open" ? <Link href="/student/timetable" className="font-medium text-brand-700 underline">Check in</Link> : s.window === "upcoming" ? `Opens ${formatTime(s.opensAt)}` : "Not marked"}</span></li>;
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-line bg-canvas p-5 sm:p-6 lg:border-l lg:border-t-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">My attendance</p>
          <p className={cn("mt-1 text-4xl font-bold", (totals?.pct ?? 0) >= 75 || !totals?.total ? "text-ink" : "text-amber-700")}>{totals?.total ? pct(totals.pct, 1) : "—"}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden><div className={cn("h-full rounded-full", (totals?.pct ?? 0) >= 75 ? "bg-emerald-500" : "bg-amber-500")} style={{ width: `${Math.min(100, totals?.pct ?? 0)}%` }} /></div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">Present</dt><dd className="text-right font-semibold">{totals?.present ?? 0}</dd>
            <dt className="text-muted">Late</dt><dd className="text-right font-semibold">{totals?.late ?? 0}</dd>
            <dt className="text-muted">Absent</dt><dd className="text-right font-semibold">{totals?.absent ?? 0}</dd>
            <dt className="text-muted">Total classes</dt><dd className="text-right font-semibold">{totals?.total ?? 0}</dd>
          </dl>
          <p className="mt-2 text-xs text-muted">Minimum 75% needed for the certificate.</p>
          {recent.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Recent</p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {recent.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{r.starts_at ? formatDay(r.starts_at) : ""} · {r.title}</span>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ring-1", STATUS_STYLE[r.status] ?? STATUS_STYLE.not_marked)}>{humanize(r.status)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/student/attendance" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">Attendance history →</Link>
        </div>
      </div>
    </section>
  );
}

function formatDay(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" }).format(new Date(iso));
}
