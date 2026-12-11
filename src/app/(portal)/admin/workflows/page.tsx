import { Workflow } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ActionForm, ConfirmAction, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select } from "@/components/ui/input";
import { runWorkflowNow, saveWorkflow } from "@/lib/actions/monitoring";
import { formatDateTime, humanize } from "@/lib/utils";

export const metadata = { title: "Workflow automation" };

const PARAM_LABELS: Record<string, string> = {
  hours_waiting: "Remind after (hours waiting)", hours_before: "Hours before the deadline", minutes_before: "Minutes before class",
  days_waiting: "Remind after (days waiting)", days_before: "Days before the due date", hours_unassigned: "Unassigned for (hours)",
};
const INTERVALS = [[15, "Every 15 minutes"], [60, "Every hour"], [360, "Every 6 hours"], [1440, "Daily"], [10080, "Weekly"]] as const;

export default async function WorkflowsPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: rules }, { data: runs }] = await Promise.all([
    supabase.from("workflow_rules").select("*").order("name"),
    supabase.from("workflow_runs").select("id, rule_key, trigger, attempt, started_at, finished_at, status, items, error").order("started_at", { ascending: false }).limit(200),
  ]);
  return (
    <>
      <PageHeader title="Workflow automation" description="Automatic in-app reminders. Each workflow can be switched on or off, runs on a schedule, never sends the same reminder twice, retries after a failure and keeps a log." />
      <div className="mb-4"><InfoNote tone="amber">Only in-app notifications are sent. Email, WhatsApp and SMS stay off until a provider is set up and you approve it.</InfoNote></div>
      {!rules?.length ? <Card><EmptyState icon={Workflow} title="Workflows are not installed" description="Run the workflow SQL file in Supabase first." /></Card> : (
        <div className="space-y-4">
          {rules.map((r) => {
            const mine = (runs ?? []).filter((x) => x.rule_key === r.key).slice(0, 5);
            const params = r.params as Record<string, number>;
            return (
              <Card key={r.key}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-bold">{r.name} {r.enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}{r.last_status === "failed" && <Badge tone="red">Last run failed ({r.consecutive_failures}×)</Badge>}</h2>
                      <p className="text-sm text-muted">{r.description}</p>
                      <p className="mt-1 text-xs text-muted">Last run: {r.last_run_at ? formatDateTime(r.last_run_at) : "never"} · Channel: in-app</p>
                    </div>
                    <ConfirmAction action={runWorkflowNow} fields={{ key: r.key }} label="Run now" title={`Run “${r.name}” now?`} description="Sends any reminders that are due and were not sent before." confirmLabel="Run" />
                  </div>
                  <ActionForm action={saveWorkflow} onSuccessClose={false} className="mt-4">
                    <input type="hidden" name="key" value={r.key} />
                    <div className="grid gap-4 sm:grid-cols-3">
                      <FormField label="Status" name="enabled"><Select id={`en-${r.key}`} name="enabled" defaultValue={r.enabled ? "on" : "off"}><option value="on">On</option><option value="off">Off</option></Select></FormField>
                      <FormField label="Check" name="interval_minutes"><Select id={`iv-${r.key}`} name="interval_minutes" defaultValue={String(r.interval_minutes)}>{INTERVALS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</Select></FormField>
                      {Object.entries(params).map(([k, v]) => <FormField key={k} label={PARAM_LABELS[k] ?? humanize(k)} name={k}><Input id={`${k}-${r.key}`} name={k} type="number" min={1} max={720} defaultValue={v} /></FormField>)}
                    </div>
                    <div className="flex justify-end"><SubmitButton size="sm">Save</SubmitButton></div>
                  </ActionForm>
                  {!!mine.length && (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-semibold text-brand-700">Recent runs</summary>
                      <ul className="mt-2 divide-y divide-line">
                        {mine.map((x) => <li key={x.id} className="py-1.5 text-xs">{formatDateTime(x.started_at)} · {humanize(x.trigger)}{x.attempt > 1 ? ` (try ${x.attempt})` : ""} · <Badge tone={x.status === "success" ? "green" : x.status === "failed" ? "red" : "gray"}>{x.status}</Badge> · {x.items} sent{x.error && <span className="block text-red-700">{x.error}</span>}</li>)}
                      </ul>
                    </details>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
