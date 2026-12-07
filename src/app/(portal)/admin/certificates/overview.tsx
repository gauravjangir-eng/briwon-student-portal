import Link from "next/link";
import { Award, BadgeCheck, CircleDashed, ExternalLink, FileDown, ShieldX, Users } from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions, type Eligibility } from "@/lib/queries";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Pagination, StatCard } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { checkDetail, EligibilityCard, GradeBadge, RequirementIcon, requirementState } from "@/components/eligibility";
import { approveCertificate, rejectCertificate, revokeCertificate } from "@/lib/actions/outcomes";
import { formatDate, formatDateTime, pct, todayInAcademy } from "@/lib/utils";

export type OverviewParams = { q?: string; batch?: string; status?: string; page?: string; enrollment?: string };
const PAGE_SIZE = 15;
const STATUS_FILTERS = [
  { value: "eligible", label: "Eligible, awaiting approval" },
  { value: "not_yet", label: "Not yet complete" },
  { value: "issued", label: "Issued" },
  { value: "revoked", label: "Revoked" },
];

/** Certificate eligibility for every enrollment the user may see. Admins also approve and revoke here. */
export async function CertificateOverview({ user, sp, basePath }: { user: CurrentUser; sp: OverviewParams; basePath: string }) {
  const canManage = user.role === "admin";
  const supabase = await createClient();
  const [batches, { data: overview }] = await Promise.all([
    batchOptions(supabase, user),
    supabase.rpc("certificate_overview", { p_batch: sp.batch || undefined }),
  ]);
  const ids = (overview ?? []).map((o) => o.enrollment_id);
  const { data: meta } = ids.length
    ? await supabase.from("enrollments")
      .select("id, students(id, full_name, student_code), batches(code, end_date, status), courses(name), certificates(id, status, certificate_number, grade, verification_token, revoked_reason)")
      .in("id", ids)
    : { data: [] };
  const byId = new Map((meta ?? []).map((m) => [m.id, m]));
  const { data: decisions } = ids.length
    ? await supabase.from("certificate_decisions").select("enrollment_id, reason, decided_at").in("enrollment_id", ids).order("decided_at", { ascending: false })
    : { data: [] };
  const lastDecision = new Map<string, { reason: string; decided_at: string }>();
  for (const d of decisions ?? []) if (!lastDecision.has(d.enrollment_id)) lastDecision.set(d.enrollment_id, d);
  const today = todayInAcademy();
  const q = (sp.q ?? "").trim().toLowerCase();

  const all = (overview ?? []).flatMap((o) => {
    const e = byId.get(o.enrollment_id);
    if (!e) return [];
    const elig = o.eligibility as unknown as Eligibility;
    const cert = e.certificates;
    const ended = e.batches?.status === "completed" || (!!e.batches?.end_date && e.batches.end_date < today);
    const status = cert?.status === "approved" ? "issued" : cert?.status === "revoked" ? "revoked" : elig.eligible ? "eligible" : "not_yet";
    return [{ e, elig, cert, ended, status }];
  }).sort((a, b) => (a.e.students?.full_name ?? "").localeCompare(b.e.students?.full_name ?? ""));

  const counts = Object.fromEntries(STATUS_FILTERS.map((f) => [f.value, all.filter((r) => r.status === f.value).length]));
  const filtered = all.filter((r) => (!sp.status || r.status === sp.status)
    && (!q || r.e.students?.full_name.toLowerCase().includes(q) || (r.e.students?.student_code ?? "").toLowerCase().includes(q)));
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const focus = sp.enrollment ? all.find((r) => r.e.id === sp.enrollment) : null;
  const link = (status: string) => `${basePath}?${new URLSearchParams({ ...(sp.batch ? { batch: sp.batch } : {}), status }).toString()}`;

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Eligible, awaiting approval" value={counts.eligible ?? 0} icon={BadgeCheck} tone="green" href={link("eligible")} />
        <StatCard label="Not yet complete" value={counts.not_yet ?? 0} icon={CircleDashed} tone="amber" href={link("not_yet")} />
        <StatCard label="Issued" value={counts.issued ?? 0} icon={Award} tone="violet" href={link("issued")} />
        <StatCard label="Revoked" value={counts.revoked ?? 0} icon={ShieldX} tone="red" href={link("revoked")} />
      </div>
      {focus && (
        <div className="mb-6">
          <EligibilityCard e={focus.elig} courseEnded={focus.ended} title={`${focus.e.students?.full_name} · ${focus.e.courses?.name}`}
            action={<Button asChild size="sm" variant="ghost"><Link href={basePath}>Close</Link></Button>} />
        </div>
      )}
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Search by name or Student ID"
          filters={[
            { name: "batch", label: "Batch", options: batches.map((b) => ({ value: b.id, label: b.code })) },
            { name: "status", label: "Status", options: STATUS_FILTERS },
          ]} />
        {!rows.length ? <EmptyState icon={Users} title="No students match" description="Try another batch or status." /> : (
          <>
            <Table>
              <THead><TR><TH>Student</TH><TH>Course / batch</TH><TH>Requirements</TH><TH>Overall</TH><TH>Grade</TH><TH>Certificate</TH>{canManage && <TH className="text-right">Action</TH>}</TR></THead>
              <TBody>
                {rows.map(({ e, elig, cert, ended }) => {
                  const states = elig.checks.map((c) => ({ c, s: requirementState(c, elig, ended) }));
                  const missing = states.filter((x) => x.s !== "passed");
                  return (
                    <TR key={e.id}>
                      <TD><Link href={`${basePath}?enrollment=${e.id}`} className="font-semibold text-brand-700 hover:underline">{e.students?.full_name}</Link><p className="font-mono text-xs text-muted">{e.students?.student_code}</p></TD>
                      <TD className="text-sm">{e.courses?.name}<span className="block text-xs text-muted">{e.batches?.code}{ended ? " · ended" : ""}</span></TD>
                      <TD className="min-w-56">
                        <div className="flex flex-wrap gap-1">{states.map(({ c, s }) => <RequirementIcon key={c.key} state={s} label={c.label} />)}</div>
                        <p className="mt-1 text-xs">{states.length - missing.length} of {states.length} passed</p>
                        {!!missing.length && (
                          <ul className="mt-1 space-y-0.5 text-xs">
                            {missing.map(({ c, s }) => <li key={c.key} className={s === "not_met" ? "text-red-700" : "text-muted"}>{s === "not_met" ? "Not met" : "Pending"}: {c.label} ({checkDetail(c)})</li>)}
                          </ul>
                        )}
                      </TD>
                      <TD>{pct(elig.overall_pct, 1)}</TD>
                      <TD><GradeBadge grade={elig.grade} /></TD>
                      <TD>
                        {cert ? <><StatusBadge status={cert.status} /><p className="font-mono text-xs text-muted">{cert.certificate_number}</p>{cert.status === "revoked" && <p className="max-w-40 text-xs text-red-700">{cert.revoked_reason}</p>}</> : <span className="text-xs text-muted">Not issued</span>}
                        {cert?.status !== "approved" && lastDecision.get(e.id) && <p className="mt-1 max-w-48 text-xs text-red-700">Declined {formatDate(lastDecision.get(e.id)!.decided_at)}: {lastDecision.get(e.id)!.reason}</p>}
                      </TD>
                      {canManage && (
                        <TD>
                          <div className="flex justify-end gap-2">
                            {cert?.status === "approved" ? (
                              <>
                                <Button asChild size="sm" variant="outline"><a href={`/api/certificates/${cert.id}`}><FileDown /> PDF</a></Button>
                                <Button asChild size="sm" variant="ghost" aria-label="Open verification page"><a href={`/verify/${cert.verification_token}`} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>
                                <ConfirmAction action={revokeCertificate} fields={{ id: cert.id }} label="Revoke" variant="ghost" title="Revoke this certificate?"
                                  description="The verification page will show it as revoked and the student is notified. The reason is kept in the history and audit log." confirmVariant="danger" reasonField={{ name: "reason", label: "Reason" }} />
                              </>
                            ) : elig.eligible ? (
                              <Dialog title={`${cert?.status === "revoked" ? "Re-issue" : "Approve"} certificate · ${e.students?.full_name}`} description={`Grade ${elig.grade} · overall ${pct(elig.overall_pct, 1)}. ${cert?.certificate_number ? `It keeps number ${cert.certificate_number}.` : "A certificate number and QR verification link will be generated."}`}
                                trigger={<Button size="sm" variant="success"><Award /> {cert?.status === "revoked" ? "Re-issue" : "Approve"}</Button>}>
                                <ActionForm action={approveCertificate}>
                                  <input type="hidden" name="enrollment_id" value={e.id} />
                                  <FormField label="Completion date" name="completion_date"><Input id="completion_date" name="completion_date" type="date" defaultValue={todayInAcademy()} /></FormField>
                                  <div className="flex justify-end"><SubmitButton variant="success">Approve & issue</SubmitButton></div>
                                </ActionForm>
                              </Dialog>
                            ) : <span className="text-xs text-muted">Not Yet Complete</span>}
                            {cert?.status !== "approved" && (
                              <ConfirmAction action={rejectCertificate} fields={{ enrollment_id: e.id }} label="Decline" variant="ghost" title={`Decline certificate · ${e.students?.full_name}`}
                                description="Nothing is deleted. The student sees your reason and is notified; you can still approve later." confirmVariant="danger" confirmLabel="Decline" reasonField={{ name: "reason", label: "Reason" }} />
                            )}
                          </div>
                        </TD>
                      )}
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} searchParams={sp} basePath={basePath} />
          </>
        )}
      </Card>
    </>
  );
}

/** Admin only: issue / revoke / re-issue history. */
export async function CertificateHistory() {
  const supabase = await createClient();
  const { data } = await supabase.from("certificate_events").select("id, event, reason, recorded_at, certificates(certificate_number, students(full_name))").order("recorded_at", { ascending: false }).limit(25);
  if (!data?.length) return null;
  return (
    <Card className="mt-6">
      <CardHeader title="Certificate history" description="Every issue, revocation and re-issue. Also recorded in the audit log." />
      <Table>
        <THead><TR><TH>When</TH><TH>Certificate no.</TH><TH>Student</TH><TH>Event</TH><TH>Reason</TH></TR></THead>
        <TBody>
          {data.map((h) => (
            <TR key={h.id}>
              <TD className="whitespace-nowrap text-xs">{formatDateTime(h.recorded_at)}</TD>
              <TD className="font-mono text-xs">{h.certificates?.certificate_number}</TD>
              <TD>{h.certificates?.students?.full_name}</TD>
              <TD><Badge tone={h.event === "revoked" ? "red" : "green"}>{h.event === "reissued" ? "Re-issued" : h.event === "issued" ? "Issued" : "Revoked"}</Badge></TD>
              <TD className="max-w-64 text-xs">{h.reason ?? "—"}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
