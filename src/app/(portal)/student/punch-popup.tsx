"use client";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Fingerprint, Loader2, MapPin, Wifi } from "lucide-react";
import { checkIn, dismissPunchPrompt } from "@/lib/actions/student";
import { punchViewFor } from "@/lib/punch";
import { cn, formatTime, humanize } from "@/lib/utils";
import type { TodaySession } from "./today-attendance";

export type PunchPopupData = {
  name: string;
  studentCode: string | null;
  /** Server time when the page was rendered, so the clock does not depend on the device clock */
  serverNow: string;
  sessions: TodaySession[];
  needsLocation: boolean;
  wifiRequired: boolean;
  /** Not enrolled in a batch: nothing to punch in to */
  enrolled: boolean;
  /** Academy policy (minutes after class start) */
  presentUntil: number;
  lateUntil: number;
};

const STATUS_STYLE: Record<string, string> = {
  present: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  late: "bg-amber-100 text-amber-800 ring-amber-200",
  absent: "bg-red-100 text-red-800 ring-red-200",
  excused: "bg-sky-100 text-sky-800 ring-sky-200",
  not_marked: "bg-slate-100 text-slate-700 ring-slate-200",
};

const TZ = "Asia/Kolkata";

/**
 * The first screen a student sees after signing in: a PUNCH IN popup for today's class.
 * Nothing is saved by opening it. Pressing PUNCH IN calls the server, which checks who the student is
 * (from the session cookie), the class, the time (server clock), the academy WiFi / GPS rules and
 * duplicates, and only then saves the attendance. The status shown afterwards is the saved one.
 */
export function PunchPopup({ data }: { data: PunchPopupData }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [phase, setPhase] = useState<"idle" | "locating" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  // Saved (or already existing) punch for the class, from the server's reply
  const [saved, setSaved] = useState<{ sessionId: string; status: string; check_in_at: string | null; fresh: boolean } | null>(null);

  const base = useMemo(() => punchViewFor(data.sessions), [data.sessions]);
  const view = saved && base.kind === "punch" && base.session.id === saved.sessionId
    ? { kind: "marked" as const, session: base.session, status: saved.status, check_in_at: saved.check_in_at }
    : base;

  const now = useServerClock(data.serverNow);
  const busy = phase !== "idle";

  const submit = async (coords: { lat: number; lng: number; accuracy: number } | null, sessionId: string) => {
    setPhase("saving");
    try {
      const r = await checkIn(sessionId, coords);
      const d = (r.data ?? {}) as { status?: string | null; check_in_at?: string | null; code?: string | null };
      if (r.ok && d.status) {
        setSaved({ sessionId, status: d.status, check_in_at: d.check_in_at ?? null, fresh: true });
        router.refresh();
      } else if (d.code === "duplicate" && d.status) {
        setSaved({ sessionId, status: d.status, check_in_at: d.check_in_at ?? null, fresh: false });
        router.refresh();
      } else {
        setError(r.message ?? "Attendance could not be saved. Please try again.");
      }
    } catch {
      setError("Network error: we could not reach the portal. Check your internet connection and press PUNCH IN again.");
    } finally {
      setPhase("idle");
    }
  };

  const punch = (sessionId: string) => {
    if (busy) return;
    setError(null);
    if (!data.needsLocation) return void submit(null, sessionId);
    if (!("geolocation" in navigator)) return setError("This browser cannot share your location, which is needed for check-in. Ask your trainer to mark you.");
    setPhase("locating");
    // One reading, only on this tap. No watchPosition: the location is never tracked.
    navigator.geolocation.getCurrentPosition(
      (pos) => void submit({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }, sessionId),
      (err) => {
        setPhase("idle");
        setError(err.code === err.PERMISSION_DENIED
          ? "Location permission was denied. Allow location for this site in your browser settings, then press PUNCH IN again."
          : "We could not get your location. Move near a window or an open area and press PUNCH IN again.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  const continueToDashboard = async () => {
    setLeaving(true);
    try { await dismissPunchPrompt(view.kind === "punch" ? view.session.id : null); } catch { /* the popup still closes; it may return on the next page load */ }
    setOpen(false);
    if (pathname !== "/student") router.push("/student");
    else router.refresh();
  };

  const status = view.kind === "marked" ? view.status : null;

  return (
    <DialogPrimitive.Root open={open}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-brand-950/80 backdrop-blur-sm" />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          data-testid="punch-popup"
          className="fixed left-1/2 top-1/2 z-50 max-h-[94dvh] w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white shadow-2xl focus:outline-none"
        >
          {/* Branding */}
          <div className="brand-gradient relative overflow-hidden px-5 pb-5 pt-6 text-center text-white sm:px-8">
            <div className="grid-pattern absolute inset-0" aria-hidden />
            <div className="relative">
              <Image src="/brand/briwon-logo-light.png" alt="Briwon Academy" width={180} height={48} className="mx-auto h-10 w-auto" priority />
              <DialogPrimitive.Title className="mt-3 text-xl font-bold sm:text-2xl">Welcome to Briwon Academy!</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-1 text-sm text-brand-100">
                {data.name}{data.studentCode && <> · <span className="font-mono font-semibold text-white" data-testid="punch-student-code">{data.studentCode}</span></>}
              </DialogPrimitive.Description>
              <div className="mx-auto mt-4 inline-flex flex-col items-center rounded-xl bg-white/10 px-5 py-2 ring-1 ring-white/20">
                <span className="font-mono text-3xl font-bold tabular-nums tracking-wide" suppressHydrationWarning aria-label="Current time">
                  {now ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, timeZone: TZ }).format(now) : " "}
                </span>
                <span className="text-xs text-brand-100" suppressHydrationWarning>
                  {now ? new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: TZ }).format(now) : " "}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4 p-5 sm:p-6">
            {/* Class + today's status */}
            {"session" in view && view.session && (
              <div className="rounded-xl border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Today&apos;s class</p>
                <p className="mt-0.5 font-semibold text-ink">{view.session.title}{view.session.module && <span className="font-normal text-muted"> · {view.session.module}</span>}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
                  <span className="inline-flex items-center gap-1"><Clock className="size-4" aria-hidden /> {formatTime(view.session.starts_at)} – {formatTime(view.session.ends_at)}</span>
                  {view.session.location && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden /> {view.session.location}</span>}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-muted">Today&apos;s attendance</span>
              <span data-testid="punch-status" role="status" className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1", STATUS_STYLE[status ?? "not_marked"] ?? STATUS_STYLE.not_marked)}>
                {status && <CheckCircle2 className="size-4" aria-hidden />} {status ? humanize(status) : view.kind === "none" ? "No session now" : "Not Marked"}
              </span>
            </div>

            {view.kind === "punch" && (
              <>
                <div className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
                  <p className="font-semibold">How to check in</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {data.wifiRequired && <li><Wifi className="mr-1 inline size-3.5" aria-hidden />Connect to the Briwon academy WiFi (Airtel or Jio). Mobile data does not count.</li>}
                    {data.needsLocation && <li>Allow location when asked. It is read once when you tap, never tracked.</li>}
                    <li>Up to {data.presentUntil} minutes after class starts you are Present, up to {data.lateUntil} minutes Late, after that Absent. The portal&apos;s clock decides, not your phone&apos;s.</li>
                    <li>You can punch in only once per class.</li>
                  </ul>
                </div>
                {error && (
                  <div role="alert" data-testid="punch-error" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{error}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => punch(view.session.id)}
                  disabled={busy}
                  aria-busy={busy}
                  data-testid="punch-in"
                  className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 text-xl font-extrabold tracking-wider text-white shadow-lg shadow-emerald-600/30 transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 disabled:cursor-wait disabled:opacity-80"
                >
                  {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <Fingerprint className="size-7" aria-hidden />}
                  {phase === "locating" ? "Getting location…" : phase === "saving" ? "Punching in…" : "PUNCH IN"}
                </button>
              </>
            )}

            {view.kind === "marked" && (
              <div data-testid="punch-marked" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
                <p className="mt-2 text-lg font-bold text-emerald-900">
                  {saved?.fresh ? "Attendance marked successfully!" : "Attendance Already Marked"}
                </p>
                <p className="mt-1 text-sm text-emerald-900">
                  {view.check_in_at ? <>Checked in at <b data-testid="punch-time">{formatTime(view.check_in_at)}</b> · </> : null}
                  Status: <b>{humanize(view.status)}</b>
                </p>
                {saved && !saved.fresh && <p className="mt-1 text-xs text-emerald-800">Your earlier punch is kept. A second punch is not allowed.</p>}
              </div>
            )}

            {view.kind === "none" && (
              <div data-testid="punch-none" className="rounded-xl bg-slate-50 p-4 text-center">
                <CalendarClock className="mx-auto size-9 text-slate-500" aria-hidden />
                <p className="mt-2 font-semibold text-ink">No attendance session scheduled right now</p>
                <p className="mt-1 text-sm text-muted">
                  {!data.enrolled ? "You are not enrolled in a batch yet. Please contact the academy office."
                    : view.next ? <>Next: <b className="text-ink">{view.next.title}</b> at {formatTime(view.next.starts_at)}. Check-in opens at <b className="text-ink">{formatTime(view.next.opensAt)}</b>.</>
                      : "Nothing has been marked. Come back when your class starts."}
                </p>
              </div>
            )}

            {view.kind === "closed" && (
              <div data-testid="punch-closed" className="rounded-xl bg-slate-50 p-4 text-center">
                <p className="font-semibold text-ink">Check-in for this class is closed</p>
                <p className="mt-1 text-sm text-muted">If this is wrong, request a correction from the Attendance page.</p>
              </div>
            )}

            <button
              type="button"
              onClick={continueToDashboard}
              disabled={leaving || busy}
              data-testid="punch-continue"
              className={cn("flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:opacity-60",
                view.kind === "punch" ? "text-brand-700 hover:bg-brand-50" : "bg-brand-600 text-white hover:bg-brand-700")}
            >
              {leaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {view.kind === "punch" ? "Skip for now, continue to Dashboard" : "Continue to Dashboard"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Ticks every second, anchored to the server's time (only for display; status is decided by the server). */
function useServerClock(serverNow: string) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setNow(new Date(Date.now() + offset));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [serverNow]);
  return now;
}
