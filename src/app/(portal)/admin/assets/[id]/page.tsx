import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { assignAsset, closeRepair, openRepair, returnAsset } from "@/lib/actions/assets";
import { ASSET_CONDITIONS } from "@/lib/erp-validation";
import { formatCurrency, formatDate, formatDateTime, humanize } from "@/lib/utils";
import { AssetForm } from "../asset-form";

export const metadata = { title: "Asset" };
const NR = <span className="text-muted">Not recorded</span>;

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("admin");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: a } = await supabase.from("assets").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [{ data: history }, { data: repairs }, { data: people }, batches] = await Promise.all([
    supabase.from("asset_assignments").select("*, batches(code)").eq("asset_id", id).order("assigned_at", { ascending: false }),
    supabase.from("asset_maintenance").select("*").eq("asset_id", id).order("opened_at", { ascending: false }),
    a.status === "available" ? supabase.from("profiles").select("id, full_name, role").eq("is_active", true).order("full_name").limit(1000) : Promise.resolve({ data: [] }),
    a.status === "available" ? batchOptions(supabase, user) : Promise.resolve([]),
  ]);
  const open = history?.find((h) => !h.returned_at);
  const openRepairRow = repairs?.find((r) => r.status !== "resolved");
  const cond = (name: string, def: string) => <Select id={name} name={name} defaultValue={def}>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>;

  return (
    <>
      <PageHeader title={`${a.asset_tag} · ${a.name}`} back={{ href: "/admin/assets", label: "Assets" }}
        description={<span className="flex items-center gap-2"><StatusBadge status={a.status} /><Badge>{humanize(a.condition)}</Badge></span>}
        actions={<div className="flex flex-wrap gap-2">
          {a.status === "available" && (
            <Dialog title="Assign asset" description="To a person, a batch or a room." trigger={<Button>Assign</Button>}>
              <ActionForm action={assignAsset}>
                <input type="hidden" name="asset_id" value={a.id} />
                <FormField label="Person" name="profile_id"><Select id="profile_id" name="profile_id" defaultValue=""><option value="">—</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.role === "trainer" ? "mentor" : p.role})</option>)}</Select></FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Or batch" name="batch_id"><Select id="batch_id" name="batch_id" defaultValue=""><option value="">—</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select></FormField>
                  <FormField label="Or room" name="location"><Input id="a_location" name="location" maxLength={150} /></FormField>
                </div>
                <FormField label="Due back (optional)" name="due_back"><Input id="due_back" name="due_back" type="date" /></FormField>
                <FormField label="Notes" name="notes"><Textarea id="a_notes" name="notes" maxLength={1000} /></FormField>
                <div className="flex justify-end"><SubmitButton>Assign</SubmitButton></div>
              </ActionForm>
            </Dialog>
          )}
          {a.status === "assigned" && (
            <Dialog title="Receive back" trigger={<Button>Return</Button>}>
              <ActionForm action={returnAsset}>
                <input type="hidden" name="asset_id" value={a.id} />
                <FormField label="Condition now" name="condition" required>{cond("condition", a.condition)}</FormField>
                <FormField label="Notes" name="notes"><Textarea id="r_notes" name="notes" maxLength={1000} /></FormField>
                <div className="flex justify-end"><SubmitButton>Mark returned</SubmitButton></div>
              </ActionForm>
            </Dialog>
          )}
          {a.status === "available" && (
            <Dialog title="Send for repair" trigger={<Button variant="outline">Repair</Button>}>
              <ActionForm action={openRepair}>
                <input type="hidden" name="asset_id" value={a.id} />
                <FormField label="Problem" name="issue" required><Textarea id="issue" name="issue" maxLength={1000} /></FormField>
                <FormField label="Vendor (optional)" name="vendor"><Input id="vendor" name="vendor" maxLength={150} /></FormField>
                <div className="flex justify-end"><SubmitButton>Log repair</SubmitButton></div>
              </ActionForm>
            </Dialog>
          )}
          {openRepairRow && (
            <Dialog title="Close repair" trigger={<Button>Repair done</Button>}>
              <ActionForm action={closeRepair}>
                <input type="hidden" name="id" value={openRepairRow.id} />
                <FormField label="What was done" name="resolution" required><Textarea id="resolution" name="resolution" maxLength={1000} /></FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Cost (₹, from the bill)" name="cost" hint="Leave empty if unknown."><Input id="cost" name="cost" type="number" step="0.01" min={0} /></FormField>
                  <FormField label="Condition now" name="condition" required>{cond("c_condition", a.condition)}</FormField>
                </div>
                <div className="flex justify-end"><SubmitButton>Close repair</SubmitButton></div>
              </ActionForm>
            </Dialog>
          )}
          <Dialog wide title="Edit asset" trigger={<Button variant="outline">Edit</Button>}><AssetForm a={a} /></Dialog>
        </div>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardBody>
          <DescriptionList items={[
            ["Category", humanize(a.category)], ["Brand / model", a.brand_model ?? "—"], ["Serial number", a.serial_number ?? "—"], ["Location", a.location ?? "—"],
            ["Purchase date", a.purchase_date ? formatDate(a.purchase_date) : NR], ["Price", a.purchase_price != null ? formatCurrency(Number(a.purchase_price)) : NR],
            ["Warranty until", a.warranty_until ? formatDate(a.warranty_until) : NR], ["Supplier", a.supplier ?? NR], ["Invoice no.", a.invoice_ref ?? NR],
          ]} />
          {a.notes && <p className="mt-4 whitespace-pre-line text-sm">{a.notes}</p>}
        </CardBody></Card>
        <Card>
          <CardHeader title="Now" />
          <CardBody className="text-sm">
            {open ? <><p className="font-semibold">{open.holder_name ?? open.batches?.code ?? open.location}</p><p className="text-muted">since {formatDate(open.assigned_at)}{open.due_back && ` · due ${formatDate(open.due_back)}`}</p></>
              : openRepairRow ? <><p className="font-semibold">In repair</p><p className="text-muted">{openRepairRow.issue}</p></> : <p className="text-muted">{humanize(a.status)}</p>}
          </CardBody>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Assignment history" />
        {!history?.length ? <EmptyState title="Never assigned" /> : (
          <div className="overflow-x-auto"><Table><THead><TR><TH>With</TH><TH>From</TH><TH>Returned</TH><TH>Condition out → in</TH><TH>Notes</TH></TR></THead>
            <TBody>{history.map((h) => <TR key={h.id}><TD>{h.holder_name ?? h.batches?.code ?? h.location}</TD><TD className="text-xs">{formatDateTime(h.assigned_at)}</TD><TD className="text-xs">{h.returned_at ? formatDateTime(h.returned_at) : <Badge tone="amber">Still out</Badge>}</TD><TD className="text-sm">{humanize(h.condition_out)} → {h.condition_in ? humanize(h.condition_in) : "—"}</TD><TD className="text-sm">{h.notes ?? "—"}</TD></TR>)}</TBody>
          </Table></div>
        )}
      </Card>
      <Card className="mt-4">
        <CardHeader title="Repairs" />
        {!repairs?.length ? <EmptyState title="No repairs" /> : (
          <div className="overflow-x-auto"><Table><THead><TR><TH>Opened</TH><TH>Problem</TH><TH>Vendor</TH><TH>Status</TH><TH>Result</TH><TH>Cost</TH></TR></THead>
            <TBody>{repairs.map((r) => <TR key={r.id}><TD className="text-xs">{formatDateTime(r.opened_at)}</TD><TD className="text-sm">{r.issue}</TD><TD className="text-sm">{r.vendor ?? "—"}</TD><TD><StatusBadge status={r.status} /></TD><TD className="text-sm">{r.resolution ?? "—"}</TD><TD className="text-sm">{r.cost != null ? formatCurrency(Number(r.cost)) : NR}</TD></TR>)}</TBody>
          </Table></div>
        )}
      </Card>
    </>
  );
}
