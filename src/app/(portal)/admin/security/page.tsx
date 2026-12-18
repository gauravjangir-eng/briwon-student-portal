import Link from "next/link";
import { AlertTriangle, KeyRound, LogIn, ShieldAlert, Bug, Timer } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, searchTerm } from "@/lib/queries";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader, Pagination, StatCard } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, type Tone } from "@/components/ui/badge";
import { ActionForm, ConfirmAction, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select } from "@/components/ui/input";
import { endUserSessions, saveAdminSignInRules } from "@/lib/actions/monitoring";
import { cn, formatDateTime, humanize } from "@/lib/utils";

export const metadata = { title: "Security" };
type SP = { tab?: string; type?: string; page?: string; q?: string; person?: string };
const TABS = [["events", "Sign-ins & alerts"], ["errors", "Application errors"], ["jobs", "Background jobs"], ["sessions", "Sessions"]] as const;
const SEV: Record<string, Tone> = { info: "gray", warning: "amber", critical: "red" };
const EVENT_TYPES = ["login_success", "login_failed", "logout", "idle_logout", "login_inactive", "device_blocked", "suspicious_activity", "admin_change", "admin_new_device", "sessions_revoked", "password_changed"];

export default async function SecurityPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("admin");
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "events";
  const supabase = await createClient();
  const { page, pageSize, from, to } = pageParams(sp, 30);
  const since = new Date(Date.now() - 86400_000).toISOString();
  const [ok24, fail24, sus7, err24, { data: rules }] = await Promise.all([
    supabase.from("security_events").select("id", { count: "exact", head: true }).eq("event_type", "login_success").gte("created_at", since),
    supabase.from("security_events").select("id", { count: "exact", head: true }).eq("event_type", "login_failed").gte("created_at", since),
    supabase.from("security_events").select("id", { count: "exact", head: true }).eq("event_type", "suspicious_activity").gte("created_at", new Date(Date.now() - 7 * 86400_000).toISOString()),
    supabase.from("app_error_logs").select("id", { count: "exact", head: true }).gte("created_at", since),
    supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  const signIn = rules as { require_admin_mfa?: boolean; admin_idle_minutes?: number } | null;

  let body: React.ReactNode = null;
  if (tab === "events") {
    let q = supabase.from("security_events").select("id, event_type, severity, profile_id, login_hash, ip_hash, user_agent, details, created_at, profiles(full_name, role)", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
    if (sp.type && EVENT_TYPES.includes(sp.type)) q = q.eq("event_type", sp.type);
    const { data, count } = await q;
    body = (
      <Card>
        <FilterBar values={sp} placeholder="(filter by event)" filters={[{ name: "type", label: "Event", options: EVENT_TYPES.map((t) => ({ value: t, label: humanize(t) })) }]} extra={<input type="hidden" name="tab" value="events" />} />
        {!data?.length ? <EmptyState icon={LogIn} title="No events yet" description="Sign-ins are recorded from now on (needs the server key)." /> : (
          <>
            <Table>
              <THead><TR><TH>When</TH><TH>Event</TH><TH>Account</TH><TH>Network</TH><TH>Details</TH></TR></THead>
              <TBody>
                {data.map((e) => (
                  <TR key={e.id}>
                    <TD className="whitespace-nowrap text-xs">{formatDateTime(e.created_at)}</TD>
                    <TD><Badge tone={SEV[e.severity]}>{humanize(e.event_type)}</Badge></TD>
                    <TD>{e.profiles ? <>{e.profiles.full_name} <span className="text-xs text-muted">({e.profiles.role === "trainer" ? "mentor" : e.profiles.role})</span></> : e.login_hash ? <span className="text-xs text-muted">Unknown login #{e.login_hash.slice(0, 8)}</span> : "—"}</TD>
                    <TD className="font-mono text-xs">{e.ip_hash ? `#${e.ip_hash.slice(0, 8)}` : "—"}</TD>
                    <TD className="text-xs text-muted">{Object.entries((e.details ?? {}) as Record<string, unknown>).filter(([k]) => k !== "by").map(([k, v]) => `${humanize(k)}: ${String(v)}`).join(" · ")}{e.user_agent && <span className="block truncate max-w-64" title={e.user_agent}>{e.user_agent}</span>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={{ ...sp, tab }} basePath="/admin/security" />
          </>
        )}
      </Card>
    );
  } else if (tab === "errors") {
    const { data, count } = await supabase.from("app_error_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
    body = (
      <Card>
        {!data?.length ? <EmptyState icon={Bug} title="No application errors" /> : (
          <>
            <Table>
              <THead><TR><TH>When</TH><TH>Where</TH><TH>Code</TH><TH>Message (scrubbed)</TH></TR></THead>
              <TBody>{data.map((e) => <TR key={e.id}><TD className="whitespace-nowrap text-xs">{formatDateTime(e.created_at)}</TD><TD className="text-xs">{e.source}{e.path && <span className="block text-muted">{e.path}</span>}</TD><TD className="font-mono text-xs">{e.code ?? "—"}</TD><TD className="text-xs">{e.message}</TD></TR>)}</TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={{ ...sp, tab }} basePath="/admin/security" />
          </>
        )}
      </Card>
    );
  } else if (tab === "jobs") {
    const [{ data: jobs, error }, { data: failedRuns }] = await Promise.all([
      supabase.rpc("job_health"),
      supabase.from("workflow_runs").select("id, rule_key, started_at, error, attempt").eq("status", "failed").order("started_at", { ascending: false }).limit(20),
    ]);
    body = (
      <div className="space-y-6">
        <Card>
          <CardHeader title="Scheduled database jobs (pg_cron)" description="Last run and failures in the last 7 days." />
          {error ? <EmptyState title="Could not read job status" /> : !jobs?.length ? <EmptyState icon={Timer} title="No scheduled jobs found" description="pg_cron may be switched off on this project: reminders and auto-submit will not run on their own." /> : (
            <Table>
              <THead><TR><TH>Job</TH><TH>Schedule</TH><TH>Last run</TH><TH>Runs (7d)</TH><TH>Failures (7d)</TH></TR></THead>
              <TBody>{jobs.map((j) => (
                <TR key={j.jobname}>
                  <TD className="font-mono text-xs">{j.jobname}{!j.active && <Badge className="ml-1">Paused</Badge>}</TD>
                  <TD className="font-mono text-xs">{j.schedule}</TD>
                  <TD className="text-xs">{j.last_start ? <>{formatDateTime(j.last_start)} <Badge tone={j.last_status === "succeeded" ? "green" : j.last_status === "failed" ? "red" : "gray"}>{j.last_status}</Badge></> : "Not run yet"}{j.last_status === "failed" && j.last_message && <span className="block text-red-700">{j.last_message}</span>}</TD>
                  <TD>{j.runs_7d}</TD>
                  <TD className={cn(j.failures_7d > 0 && "font-bold text-red-700")}>{j.failures_7d}</TD>
                </TR>
              ))}</TBody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Failed workflow runs" description="Retried automatically up to 3 times; admins are notified after that." action={<Link href="/admin/workflows" className="text-sm font-semibold text-brand-700 hover:underline">Workflows</Link>} />
          {!failedRuns?.length ? <EmptyState title="No failed workflow runs" /> : (
            <ul className="divide-y divide-line text-sm">{failedRuns.map((r) => <li key={r.id} className="px-5 py-2.5"><b>{humanize(r.rule_key)}</b> · try {r.attempt} · {formatDateTime(r.started_at)}<span className="block text-xs text-red-700">{r.error}</span></li>)}</ul>
          )}
        </Card>
      </div>
    );
  } else {
    const t = searchTerm(sp.q);
    const { data: people } = t ? await supabase.from("profiles").select("id, full_name, email, role").or(`full_name.ilike.%${t}%,email.ilike.%${t}%`).limit(10) : { data: [] };
    const person = sp.person && /^[0-9a-f-]{36}$/i.test(sp.person) ? sp.person : null;
    const [{ data: sessions }, { data: who }] = person ? await Promise.all([supabase.rpc("admin_user_sessions", { p_profile: person }), supabase.from("profiles").select("full_name, role").eq("id", person).maybeSingle()]) : [{ data: null }, { data: null }];
    body = (
      <div className="space-y-6">
        <Card>
          <FilterBar q={sp.q} values={sp} placeholder="Search a person by name or email" extra={<input type="hidden" name="tab" value="sessions" />} />
          {!!people?.length && <ul className="divide-y divide-line text-sm">{people.map((p) => <li key={p.id} className="px-5 py-2.5"><Link className="font-medium text-brand-700 hover:underline" href={`/admin/security?tab=sessions&person=${p.id}`}>{p.full_name || p.email}</Link> <span className="text-xs text-muted">{p.role === "trainer" ? "mentor" : p.role}</span></li>)}</ul>}
        </Card>
        {person && (
          <Card>
            <CardHeader title={`Sessions · ${who?.full_name ?? ""}`} description="Signed-in browsers and phones for this account." action={!!sessions?.length && <ConfirmAction action={endUserSessions} fields={{ profile_id: person }} label="End all sessions" title="Sign this person out everywhere?" description="All their devices must sign in again. Use this for a lost phone or a suspected break-in." confirmVariant="danger" confirmLabel="End sessions" />} />
            {!sessions?.length ? <EmptyState icon={KeyRound} title="No active sessions" /> : (
              <Table>
                <THead><TR><TH>Started</TH><TH>Last active</TH><TH>Device</TH><TH>Two-step</TH></TR></THead>
                <TBody>{sessions.map((s) => <TR key={s.session_id}><TD className="text-xs">{formatDateTime(s.created_at)}</TD><TD className="text-xs">{s.updated_at ? formatDateTime(s.updated_at) : "—"}</TD><TD className="max-w-72 truncate text-xs" title={s.user_agent ?? ""}>{s.user_agent ?? "—"}</TD><TD>{s.aal === "aal2" ? <Badge tone="green">Yes</Badge> : <Badge>No</Badge>}</TD></TR>)}</TBody>
              </Table>
            )}
          </Card>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Security" description="Sign-in history, failed and suspicious sign-ins, application errors, background jobs and sessions. Passwords, tokens and raw IP addresses are never stored." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Sign-ins (24 h)" value={ok24.count ?? 0} icon={LogIn} tone="green" />
        <StatCard label="Failed sign-ins (24 h)" value={fail24.count ?? 0} icon={AlertTriangle} tone="amber" href="/admin/security?type=login_failed" />
        <StatCard label="Suspicious (7 days)" value={sus7.count ?? 0} icon={ShieldAlert} tone="red" href="/admin/security?type=suspicious_activity" />
        <StatCard label="App errors (24 h)" value={err24.count ?? 0} icon={Bug} tone="violet" href="/admin/security?tab=errors" />
      </div>
      <Card className="mb-4">
        <CardHeader title="Admin sign-in rules" description="Extra protection for admin accounts, which can see every student's data and fees." />
        <div className="p-5">
          <ActionForm action={saveAdminSignInRules} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <FormField label="Two-step sign-in for admins" name="require_admin_mfa" hint={me.hasMfa ? "Required: an admin without it can only open the Account page until it is set up." : "Set it up on your Account page before you can require it."}>
              <Select id="require_admin_mfa" name="require_admin_mfa" defaultValue={signIn?.require_admin_mfa === false ? "off" : "on"}>
                <option value="on">Required (recommended)</option>
                <option value="off">Optional</option>
              </Select>
            </FormField>
            <FormField label="Sign admins out after (minutes idle)" name="admin_idle_minutes" hint="0 switches it off. A warning shows one minute before.">
              <Input id="admin_idle_minutes" name="admin_idle_minutes" type="number" min={0} max={480} defaultValue={signIn?.admin_idle_minutes ?? 30} />
            </FormField>
            <SubmitButton pendingText="Saving…">Save</SubmitButton>
          </ActionForm>
          <p className="mt-3 text-xs text-muted">Every admin also gets a notification when someone is made admin, an admin is removed or deactivated, or an admin signs in from a new browser or device.</p>
        </div>
      </Card>
      <div className="mb-4 flex flex-wrap gap-1 border-b border-line">
        {TABS.map(([k, l]) => <Link key={k} href={`/admin/security?tab=${k}`} className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-semibold", tab === k ? "border-brand-500 text-brand-700" : "border-transparent text-muted hover:text-ink")}>{l}</Link>)}
      </div>
      {body}
      <div className="mt-4"><InfoNote>Five failed sign-ins for one account (or ten from one network) within 15 minutes raise a “suspicious activity” alert to all admins, at most once an hour. Records are kept 180 days (errors 90 days). Who-changed-what history is in the <Link href="/admin/audit" className="font-semibold underline">Audit log</Link>.</InfoNote></div>
    </>
  );
}
