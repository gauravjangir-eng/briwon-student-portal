import Link from "next/link";
import { Boxes, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, searchTerm } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Pagination, StatCard } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ASSET_CATEGORIES } from "@/lib/erp-validation";
import { formatDate, humanize } from "@/lib/utils";
import { AssetForm } from "./asset-form";

export const metadata = { title: "Assets" };
const STATUSES = ["available", "assigned", "maintenance", "lost", "retired"];

export default async function AssetsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const supabase = await createClient();
  const { from, to, page, pageSize } = pageParams(sp, 25);
  let q = supabase.from("assets").select("id, asset_tag, name, category, brand_model, serial_number, location, condition, status, warranty_until, asset_assignments(holder_name, location, due_back, returned_at, batches(code))", { count: "exact" });
  const term = searchTerm(sp.q);
  if (term) q = q.or(`name.ilike.%${term}%,asset_tag.ilike.%${term}%,serial_number.ilike.%${term}%,location.ilike.%${term}%`);
  if (sp.category && (ASSET_CATEGORIES as readonly string[]).includes(sp.category)) q = q.eq("category", sp.category);
  if (sp.status && STATUSES.includes(sp.status)) q = q.eq("status", sp.status);
  const [{ data: rows, count }, { data: all }] = await Promise.all([
    q.order("asset_tag").range(from, to),
    supabase.from("assets").select("status, warranty_until"),
  ]);
  const by = (s: string) => (all ?? []).filter((a) => a.status === s).length;
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);
  const expiring = (all ?? []).filter((a) => a.warranty_until && a.warranty_until >= today && a.warranty_until <= soon).length;

  return (
    <>
      <PageHeader title="Assets & inventory" description="Laptops, projectors, furniture and licences: who has what, repairs and history. Purchase price and warranty show only when entered from the bill."
        actions={<Dialog wide title="Add asset" description="The asset tag is created automatically." trigger={<Button><Plus /> Add asset</Button>}><AssetForm /></Dialog>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Available" value={by("available")} tone="green" href="/admin/assets?status=available" />
        <StatCard label="Assigned" value={by("assigned")} href="/admin/assets?status=assigned" />
        <StatCard label="In repair" value={by("maintenance")} tone="amber" href="/admin/assets?status=maintenance" />
        <StatCard label="Warranty ends in 60 days" value={expiring} tone="violet" hint="only where a date was entered" />
      </div>
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Search name, tag, serial or location" filters={[
          { name: "category", label: "Category", options: ASSET_CATEGORIES.map((c) => ({ value: c, label: humanize(c) })) },
          { name: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: humanize(s) })) },
        ]} />
        {!rows?.length ? <EmptyState icon={Boxes} title={term || sp.status || sp.category ? "Nothing matches" : "No assets yet"} description="Add the academy's equipment as you check it. Nothing is pre-filled." /> : (
          <div className="overflow-x-auto"><Table>
            <THead><TR><TH>Tag</TH><TH>Asset</TH><TH>Status</TH><TH>With / where</TH><TH>Condition</TH><TH>Warranty</TH></TR></THead>
            <TBody>{rows.map((a) => {
              const open = a.asset_assignments.find((x) => !x.returned_at);
              return (
                <TR key={a.id}>
                  <TD className="font-mono text-xs"><Link href={`/admin/assets/${a.id}`} className="text-brand-700 hover:underline">{a.asset_tag}</Link></TD>
                  <TD><Link href={`/admin/assets/${a.id}`} className="font-semibold hover:underline">{a.name}</Link><p className="text-xs text-muted">{humanize(a.category)}{a.brand_model ? ` · ${a.brand_model}` : ""}{a.serial_number ? ` · SN ${a.serial_number}` : ""}</p></TD>
                  <TD><StatusBadge status={a.status} /></TD>
                  <TD className="text-sm">{open ? <>{open.holder_name ?? open.batches?.code ?? open.location}{open.due_back && <span className={`block text-xs ${open.due_back < today ? "text-red-600" : "text-muted"}`}>due {formatDate(open.due_back)}</span>}</> : a.location ?? "—"}</TD>
                  <TD><Badge>{humanize(a.condition)}</Badge></TD>
                  <TD className="text-sm">{a.warranty_until ? formatDate(a.warranty_until) : <span className="text-muted">Not recorded</span>}</TD>
                </TR>
              );
            })}</TBody>
          </Table></div>
        )}
        <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/admin/assets" />
      </Card>
    </>
  );
}
