import Link from "next/link";
import { Coins, Rocket, TriangleAlert } from "lucide-react";
import { Progress } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { PointsStatus } from "@/lib/points-status";

/** Top of the student dashboard: course progress and points, with a "work more" hint when points are low. */
export function ProgressBars({ course, sessionsDone, sessionsTotal, balance, goal, status }: {
  course: number; sessionsDone: number; sessionsTotal: number; balance: number; goal: number; status: PointsStatus;
}) {
  return (
    <section aria-label="My progress" className="mb-6 grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold"><Rocket className="size-4 text-brand-600" /> Course progress</p>
          <span className="font-display text-lg font-bold text-brand-700">{course}%</span>
        </div>
        <Progress value={course} className="mt-2 h-3" tone={course >= 100 ? "green" : "brand"} />
        <p className="mt-1.5 text-xs text-muted">{sessionsTotal ? `${sessionsDone} of ${sessionsTotal} classes done` : "Classes are not scheduled yet"}</p>
      </div>
      <Link href="/student/points" className={cn("block rounded-2xl border bg-white p-4 shadow-card hover:bg-brand-50/40", status.low ? "border-amber-300" : "border-line")}>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold"><Coins className="size-4 text-amber-500" /> My points</p>
          <span className={cn("font-display text-lg font-bold", status.low ? "text-red-700" : "text-brand-700")}>{balance}<span className="text-xs font-medium text-muted"> / {goal}</span></span>
        </div>
        <Progress value={status.pct} className="mt-2 h-3" tone={status.tone} />
        <p className={cn("mt-1.5 flex items-start gap-1.5 text-xs", status.low ? "font-semibold text-amber-800" : "text-muted")}>
          {status.low && <TriangleAlert className="mt-px size-3.5 shrink-0" />}{status.message}
        </p>
      </Link>
    </section>
  );
}
