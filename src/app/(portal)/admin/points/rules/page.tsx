import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, FieldError, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { saveRules } from "@/lib/actions/points";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "Points rules" };

export default async function PointsRulesPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: rules }, { data: st }] = await Promise.all([
    supabase.from("points_rules").select("key, label, description, points, enabled, version").order("sort_order"),
    supabase.from("academy_settings").select("points_allow_negative, points_start_at").eq("id", 1).single(),
  ]);

  return (
    <>
      <PageHeader title="Points rules" description="How many points each activity gives or takes. Changing a value or switching a rule off creates a new rule version; past transactions keep the value they were given."
        actions={<Button asChild variant="outline"><Link href="/admin/points">Points overview</Link></Button>} />

      <Card>
        <CardHeader title="Rules" />
        <ActionForm action={saveRules} onSuccessClose={false}>
          <Table>
            <THead><TR><TH>Rule</TH><TH className="w-32">Points</TH><TH className="w-20">On</TH><TH className="w-24">Version</TH></TR></THead>
            <TBody>
              {(rules ?? []).map((r) => (
                <TR key={r.key}>
                  <TD><p className="font-medium">{r.label}</p><p className="text-xs text-muted">{r.description}</p></TD>
                  <TD>
                    <Input name={`points:${r.key}`} type="number" step={1} defaultValue={r.points} min={r.key === "behaviour_bonus" ? 1 : -100} max={r.key === "behaviour_bonus" ? 20 : 100} aria-label={`Points for ${r.label}`}
                      className={cn("font-semibold tabular-nums", r.points > 0 ? "text-emerald-700" : r.points < 0 ? "text-red-700" : "")} />
                    <FieldError name={`points:${r.key}`} />
                  </TD>
                  <TD><input type="checkbox" name={`enabled:${r.key}`} defaultChecked={r.enabled} className="size-4 accent-brand-700" aria-label={`${r.label} on`} /></TD>
                  <TD><Badge tone="gray">v{r.version}</Badge></TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <CardBody className="space-y-3 border-t border-line">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_negative" defaultChecked={st?.points_allow_negative ?? false} className="size-4 accent-brand-700" /> Allow a student&apos;s balance to go below 0</label>
            <InfoNote>
              Points count activity from {formatDate(st?.points_start_at)} onwards, so existing records were not back-dated. Attendance points are given when a class is marked completed, or by the hourly job for classes that ended over a day ago.
              &ldquo;Missed assignment&rdquo; penalties are applied by the same job, once per assignment.
            </InfoNote>
            <div className="flex justify-end"><SubmitButton>Save rules</SubmitButton></div>
          </CardBody>
        </ActionForm>
      </Card>
    </>
  );
}
