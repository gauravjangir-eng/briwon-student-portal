import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { Eligibility } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { cn, formatCurrency, humanize, pct } from "@/lib/utils";

export function GradeBadge({ grade }: { grade: string }) {
  const tone = grade === "Distinction" ? "violet" : grade === "Merit" ? "blue" : grade === "Pass" ? "green" : "amber";
  return <Badge tone={tone}>{grade}</Badge>;
}

/** Requirement detail text, with money shown as currency (the database sends a plain number). */
export const checkDetail = (c: { detail: string }) => c.detail.replace(/Balance due: (\d+(?:\.\d+)?)/, (_, n: string) => `Balance due: ${formatCurrency(Number(n))}`);

export type RequirementState = "passed" | "pending" | "not_met";
type Check = Eligibility["checks"][number];

/**
 * Passed: the rule is met. Not met: it has definitely failed (a recorded score is below the bar,
 * fees are overdue, or the course has ended without it). Pending: still in progress or awaiting
 * submission or grading.
 */
export function requirementState(c: Check, e: Eligibility, courseEnded: boolean): RequirementState {
  if (c.met) return "passed";
  switch (c.key) {
    case "capstone_score": return e.metrics.capstone_pct != null ? "not_met" : courseEnded ? "not_met" : "pending";
    case "final_assessment": return e.metrics.final_assessment_pct != null ? "not_met" : courseEnded ? "not_met" : "pending";
    case "fees": return e.metrics.fee_status === "overdue" || courseEnded ? "not_met" : "pending";
    default: return courseEnded ? "not_met" : "pending";
  }
}

const STATE_UI: Record<RequirementState, { label: string; tone: "green" | "amber" | "red"; icon: typeof CheckCircle2; box: string; text: string }> = {
  passed: { label: "Passed", tone: "green", icon: CheckCircle2, box: "border-emerald-200 bg-emerald-50/60", text: "text-emerald-700" },
  pending: { label: "Pending", tone: "amber", icon: CircleDashed, box: "border-line bg-white", text: "text-muted" },
  not_met: { label: "Not met", tone: "red", icon: XCircle, box: "border-red-200 bg-red-50/50", text: "text-red-700" },
};

export function RequirementBadge({ state }: { state: RequirementState }) {
  return <Badge tone={STATE_UI[state].tone}>{STATE_UI[state].label}</Badge>;
}

/** Small coloured icon for compact tables, with the requirement in the tooltip. */
export function RequirementIcon({ state, label }: { state: RequirementState; label: string }) {
  const ui = STATE_UI[state];
  const Icon = ui.icon;
  const color = state === "passed" ? "text-emerald-600" : state === "pending" ? "text-amber-500" : "text-red-600";
  return <span title={`${label}: ${ui.label}`} aria-label={`${label}: ${ui.label}`}><Icon className={cn("size-4", color)} /></span>;
}

export function EligibilityCard({ e, title = "Certificate eligibility", action, courseEnded = false }: { e: Eligibility | null; title?: string; action?: React.ReactNode; courseEnded?: boolean }) {
  if (!e) return null;
  const met = e.checks.filter((c) => c.met).length;
  return (
    <Card>
      <CardHeader title={title} description={`${met} of ${e.checks.length} requirements passed · overall ${pct(e.overall_pct, 1)}`} action={<div className="flex items-center gap-2"><GradeBadge grade={e.grade} />{action}</div>} />
      <CardBody>
        <Progress value={(met * 100) / e.checks.length} tone={e.eligible ? "green" : "brand"} className="mb-5" />
        <ul className="grid gap-3 sm:grid-cols-2">
          {e.checks.map((c) => {
            const state = requirementState(c, e, courseEnded);
            const ui = STATE_UI[state];
            const Icon = ui.icon;
            return (
              <li key={c.key} className={cn("flex gap-3 rounded-xl border p-3", ui.box)}>
                <Icon className={cn("mt-0.5 size-5 shrink-0", state === "passed" ? "text-emerald-600" : state === "pending" ? "text-amber-500" : "text-red-600")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{c.label}</p><RequirementBadge state={state} /></div>
                  <p className={cn("text-xs", ui.text)}>{checkDetail(c)}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-4">
          <Metric label="Attendance" value={pct(e.metrics.attendance.pct, 1)} />
          <Metric label="Assignments on time" value={pct(e.metrics.assignment_on_time_pct)} />
          <Metric label="Final assessment" value={e.metrics.final_assessment_pct == null ? "—" : pct(e.metrics.final_assessment_pct, 1)} />
          <Metric label="Fees" value={humanize(e.metrics.fee_status)} />
        </div>
      </CardBody>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted">{label}</p><p className="font-semibold">{value}</p></div>;
}
