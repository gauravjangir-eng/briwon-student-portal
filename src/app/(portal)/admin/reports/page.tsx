import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { SimpleBarChart } from "@/components/charts-lazy";
import { ReportsGrid } from "../../reports/reports-grid";

export const metadata = { title: "Reports & exports" };


export default async function ReportsPage() {
  const user = await requireRole("admin");
  const supabase = await createClient();
  const [batches, { data: enr }] = await Promise.all([batchOptions(supabase, user), supabase.from("enrollments").select("batches(code)").eq("status", "active")]);
  const perBatch = Object.entries((enr ?? []).reduce<Record<string, number>>((m, e) => { const k = e.batches?.code ?? "?"; m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([label, value]) => ({ label, value }));
  return (
    <>
      <PageHeader title="Reports & exports" description="Download as Excel, CSV or PDF. Every export is recorded in the audit log."
        actions={<Link href="/admin/reports/daily" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"><CalendarDays className="size-4" /> Daily report</Link>} />
      <Card className="mb-6">
        <CardHeader title="Active students per batch" />
        <CardBody><SimpleBarChart data={perBatch} /></CardBody>
      </Card>
      <ReportsGrid role="admin" batches={batches} />
    </>
  );
}
