import { FileSpreadsheet } from "lucide-react";
import type { Role } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { reportsFor } from "@/lib/reports";

/** Report cards with CSV / Excel / PDF buttons; only the reports this role may export. */
export function ReportsGrid({ role, batches }: { role: Role; batches: { id: string; code: string }[] }) {
  const list = reportsFor(role);
  return (
    <>
      <Card className="mb-6">
        <CardHeader title="Filters" description="Applied to the reports that support them (batch and date range)." />
        <CardBody>
          <form id="filters" className="grid gap-4 sm:grid-cols-3">
            {role !== "student" && <Select name="batch" defaultValue="" aria-label="Batch"><option value="">{role === "admin" ? "All batches" : "All my batches"}</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select>}
            <Input name="from" type="date" aria-label="From date" />
            <Input name="to" type="date" aria-label="To date" />
          </form>
        </CardBody>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => (
          <Card key={r.key}>
            <CardBody className="flex h-full flex-col">
              <FileSpreadsheet className="size-6 text-brand-500" />
              <h2 className="mt-3 font-bold">{role === "student" ? r.studentTitle ?? r.title : r.title}</h2>
              <p className="mt-1 flex-1 text-sm text-muted">{r.text}{r.filters?.length ? <span className="block text-xs">Filters: {r.filters.join(", ")}</span> : null}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {(["csv", "xlsx", "pdf"] as const).map((f) => (
                  <Button key={f} form="filters" formAction={`/api/export/${r.key}`} formMethod="get" type="submit" name="format" value={f} variant={f === "xlsx" ? "primary" : "outline"} size="sm">
                    {f === "xlsx" ? "Excel" : f.toUpperCase()}
                  </Button>
                ))}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </>
  );
}
