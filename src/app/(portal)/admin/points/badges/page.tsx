import { Award } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { revokeBadge, runBadgeAwards, saveBadge } from "@/lib/actions/gamification";
import { formatDateTime, humanize } from "@/lib/utils";

export const metadata = { title: "Badges" };

const CRITERIA: Record<string, string> = {
  points_total: "total points (ledger)", attendance_present: "classes present or late", assignments_on_time: "on-time assignments approved by the mentor",
  exams_passed: "online exams passed", projects_approved: "projects approved", certificate: "approved certificates",
};

export default async function BadgesPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: badges }, { data: awards }] = await Promise.all([
    supabase.from("badges").select("*").order("sort_order"),
    supabase.from("student_badges").select("id, badge_key, awarded_at, evidence, revoked_at, revoke_reason, students(student_code, full_name)").order("awarded_at", { ascending: false }).limit(200),
  ]);
  const name = new Map((badges ?? []).map((b) => [b.key, b.name]));
  return (
    <>
      <PageHeader title="Badges" back={{ href: "/admin/points", label: "Points" }} description="Badges are awarded automatically every hour from verified records. Nobody can award one by hand, and students cannot claim them."
        actions={<ActionForm action={runBadgeAwards}><SubmitButton variant="outline">Award now</SubmitButton></ActionForm>} />
      <div className="mb-4"><InfoNote tone="amber">All badges start switched off. Check the name and the threshold, then switch on the ones the academy wants. Revoking needs a reason and is kept in the audit log.</InfoNote></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(badges ?? []).map((b) => (
          <Card key={b.key}><CardBody>
            <div className="flex items-start justify-between gap-2">
              <p className="flex items-center gap-2 font-bold"><Award className="size-4 text-brand-600" />{b.name}</p>
              {b.enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted">{b.description}</p>
            <p className="mt-2 text-xs text-muted">Needs {b.threshold} {CRITERIA[b.criteria] ?? humanize(b.criteria)}.</p>
            <Dialog title={`Edit “${b.name}”`} description={`Measures: ${CRITERIA[b.criteria]}. What a badge measures cannot change.`} trigger={<Button size="sm" variant="outline" className="mt-3">Edit</Button>}>
              <ActionForm action={saveBadge}>
                <input type="hidden" name="key" value={b.key} />
                <FormField label="Name" name="name" required><Input id={`n-${b.key}`} name="name" maxLength={60} defaultValue={b.name} /></FormField>
                <FormField label="Description" name="description" required><Textarea id={`d-${b.key}`} name="description" maxLength={300} defaultValue={b.description} /></FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Threshold" name="threshold" required><Input id={`t-${b.key}`} name="threshold" type="number" min={1} max={100000} defaultValue={b.threshold} /></FormField>
                  <FormField label="Status" name="enabled"><Select id={`e-${b.key}`} name="enabled" defaultValue={b.enabled ? "on" : "off"}><option value="on">On</option><option value="off">Off</option></Select></FormField>
                </div>
                <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
              </ActionForm>
            </Dialog>
          </CardBody></Card>
        ))}
      </div>
      <Card className="mt-6">
        <CardHeader title="Recent awards" />
        {!awards?.length ? <EmptyState icon={Award} title="No badges awarded yet" /> : (
          <div className="overflow-x-auto"><Table>
            <THead><TR><TH>Student</TH><TH>Badge</TH><TH>When</TH><TH>Evidence</TH><TH /></TR></THead>
            <TBody>{awards.map((a) => {
              const e = a.evidence as { value?: number; threshold?: number };
              return (
                <TR key={a.id}>
                  <TD>{a.students?.full_name} <span className="text-xs text-muted">{a.students?.student_code}</span></TD>
                  <TD>{name.get(a.badge_key) ?? a.badge_key} {a.revoked_at && <Badge tone="red">Revoked</Badge>}</TD>
                  <TD className="text-xs">{formatDateTime(a.awarded_at)}</TD>
                  <TD className="text-xs">{e?.value ?? "—"} / {e?.threshold ?? "—"}{a.revoke_reason && <span className="block text-muted">Revoked: {a.revoke_reason}</span>}</TD>
                  <TD>{a.revoked_at
                    ? <ConfirmAction action={revokeBadge} fields={{ id: a.id, restore: "1" }} label="Restore" title="Restore this badge?" reasonField={{ name: "reason", label: "Reason" }} confirmLabel="Restore" />
                    : <ConfirmAction action={revokeBadge} fields={{ id: a.id }} label="Revoke" title="Revoke this badge?" description="It will not be awarded again unless you restore it." reasonField={{ name: "reason", label: "Reason" }} confirmVariant="danger" confirmLabel="Revoke" />}</TD>
                </TR>
              );
            })}</TBody>
          </Table></div>
        )}
      </Card>
    </>
  );
}
