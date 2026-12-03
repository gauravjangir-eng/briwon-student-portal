import { headers } from "next/headers";
import { Wifi } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { settings } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { ActionForm, ConfirmAction, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { addAcademyNetwork, removeAcademyNetwork, saveCheckInNetworkMode, setAcademyNetworkActive } from "@/lib/actions/network";
import { clientIpFromHeaders, NETWORK_MODES, suggestedNetwork, type NetworkMode } from "@/lib/network";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Attendance WiFi" };

const PROVIDERS = { airtel: "Airtel", jio: "Jio", other: "Other" } as const;

export default async function AttendanceWifiPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const myIp = clientIpFromHeaders(await headers());
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [s, { data: networks }, { data: match }, { data: blocked }] = await Promise.all([
    settings(supabase),
    supabase.from("academy_networks").select("id, label, provider, network, is_active, created_at").order("created_at"),
    myIp ? supabase.rpc("academy_network_match", { p_ip: myIp }) : Promise.resolve({ data: null }),
    supabase.from("check_in_attempts").select("client_ip, attempted_at").eq("result", "not_on_network").gte("attempted_at", since).order("attempted_at", { ascending: false }).limit(500),
  ]);
  const mode = (s.checkin_network_mode ?? "off") as NetworkMode;
  const m = match as { valid?: boolean; matched?: boolean; label?: string } | null;
  const activeCount = (networks ?? []).filter((n) => n.is_active).length;
  const blockedByIp = new Map<string, { count: number; last: string }>();
  for (const b of blocked ?? []) {
    const ip = String(b.client_ip ?? "");
    if (!ip) continue;
    const cur = blockedByIp.get(ip);
    blockedByIp.set(ip, { count: (cur?.count ?? 0) + 1, last: cur?.last ?? b.attempted_at });
  }

  return (
    <>
      <PageHeader title="Attendance WiFi" back={{ href: "/admin/settings", label: "Settings" }}
        description="Count student check-ins only when the phone is on Briwon's Airtel or Jio WiFi. The portal checks the internet address (public IP) the check-in comes from, on the server." />

      {mode !== "off" && activeCount === 0 && <div className="mb-4"><InfoNote tone="amber">The WiFi check is on but no network is active, so nobody can check in. Add the academy WiFi below.</InfoNote></div>}
      {!hasServiceRoleKey() && <div className="mb-4"><InfoNote tone="amber">The WiFi check needs <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server (Vercel → Environment variables). Until then only the GPS check works.</InfoNote></div>}

      <Card className="mb-6">
        <CardHeader title="This connection" description="Open this page on a phone or laptop connected to the academy WiFi to add it in one tap." />
        <CardBody className="flex flex-wrap items-center gap-3">
          <Wifi className="size-5 text-brand-700" />
          {myIp ? <>
            <span className="text-sm">Your internet address: <span className="font-mono font-semibold">{myIp}</span></span>
            {m?.matched ? <Badge tone="green">On academy network: {m.label}</Badge> : <Badge tone="amber">Not in the list</Badge>}
            {!m?.matched && (
              <ActionForm action={addAcademyNetwork} className="flex flex-wrap items-end gap-2 space-y-0">
                <input type="hidden" name="network" value={suggestedNetwork(myIp)} />
                <Select name="provider" defaultValue="airtel" aria-label="Provider" className="w-28">
                  <option value="airtel">Airtel</option><option value="jio">Jio</option><option value="other">Other</option>
                </Select>
                <Input name="label" defaultValue="Academy WiFi" aria-label="Name" className="w-44" />
                <SubmitButton size="sm">Add this WiFi</SubmitButton>
              </ActionForm>
            )}
          </> : <span className="text-sm text-muted">Could not read your internet address here (it works on the live Vercel site).</span>}
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="Check-in rule" />
        <CardBody>
          <ActionForm action={saveCheckInNetworkMode} className="space-y-3">
            {(Object.keys(NETWORK_MODES) as NetworkMode[]).map((k) => (
              <label key={k} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50">
                <input type="radio" name="mode" value={k} defaultChecked={mode === k} className="mt-0.5 size-4 accent-brand-700" />
                <span><span className="font-medium">{NETWORK_MODES[k].label}</span><span className="block text-muted">{NETWORK_MODES[k].hint}</span></span>
              </label>
            ))}
            <div className="flex justify-end"><SubmitButton>Save rule</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="Academy networks" description="Use the router's public IP address, not 192.168.x.x. For IPv6 add the /64 range, because every phone gets its own IPv6 address." />
        {networks?.length ? (
          <Table>
            <THead><TR><TH>Name</TH><TH>Provider</TH><TH>Address / range</TH><TH>Status</TH><TH>Added</TH><TH className="text-right">Actions</TH></TR></THead>
            <TBody>
              {networks.map((n) => (
                <TR key={n.id}>
                  <TD className="font-medium">{n.label}</TD>
                  <TD>{PROVIDERS[n.provider as keyof typeof PROVIDERS] ?? n.provider}</TD>
                  <TD className="font-mono text-xs">{String(n.network)}</TD>
                  <TD>{n.is_active ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</TD>
                  <TD className="text-xs text-muted">{formatDateTime(n.created_at)}</TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-2">
                      <ConfirmAction action={setAcademyNetworkActive} fields={{ id: n.id, active: String(!n.is_active) }} label={n.is_active ? "Switch off" : "Switch on"}
                        title={n.is_active ? `Switch off ${n.label}?` : `Switch on ${n.label}?`} description={n.is_active ? "Check-ins from this network will stop counting." : "Check-ins from this network will count again."} />
                      <ConfirmAction action={removeAcademyNetwork} fields={{ id: n.id }} label="Remove" variant="ghost" confirmVariant="primary"
                        title={`Remove ${n.label}?`} description="Check-ins from this address will stop counting. You can add it again later." />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState title="No academy network yet" description="Add the Airtel and Jio WiFi below, or use “Add this WiFi” while connected to it." icon={Wifi} />}
        <CardBody className="border-t border-line">
          <ActionForm action={addAcademyNetwork} resetOnSuccess className="grid gap-4 space-y-0 sm:grid-cols-4 sm:items-end">
            <FormField label="Name" name="label" required><Input id="label" name="label" placeholder="Airtel WiFi" /></FormField>
            <FormField label="Provider" name="provider"><Select id="provider" name="provider" defaultValue="airtel"><option value="airtel">Airtel</option><option value="jio">Jio</option><option value="other">Other</option></Select></FormField>
            <FormField label="Public IP or range" name="network" required><Input id="network" name="network" placeholder="49.36.10.5" className="font-mono" /></FormField>
            <SubmitButton>Add network</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Blocked check-ins (last 7 days)" description="Check-ins refused because the phone was not on an academy network. If the academy's address changed, it shows up here; add it only if you are sure it is the academy WiFi." />
        {blockedByIp.size ? (
          <Table>
            <THead><TR><TH>Internet address</TH><TH>Attempts</TH><TH>Last attempt</TH></TR></THead>
            <TBody>{[...blockedByIp].slice(0, 20).map(([ip, v]) => (
              <TR key={ip}><TD className="font-mono text-xs">{ip}</TD><TD>{v.count}</TD><TD className="text-xs text-muted">{formatDateTime(v.last)}</TD></TR>
            ))}</TBody>
          </Table>
        ) : <p className="p-5 text-sm text-muted">No blocked check-ins.</p>}
      </Card>
    </>
  );
}
