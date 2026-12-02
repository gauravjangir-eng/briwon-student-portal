import Link from "next/link";
import { Gift, PhoneCall, UserPlus, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, searchTerm } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Pagination, StatCard } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { formatDate, humanize } from "@/lib/utils";
import { REFERRAL_STATUSES } from "@/lib/validation";
import { ReferralUpdateForm } from "./referral-update-form";

export const metadata = { title: "Student referrals" };

type SP = { q?: string; status?: string; page?: string };

export default async function ReferralsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const supabase = await createClient();
  const { page, pageSize, from, to } = pageParams(sp);

  let q = supabase.from("referrals")
    .select("id, full_name, phone, email, city, message, status, admin_note, created_at, courses(name), students(id, full_name, student_code)", { count: "exact" })
    .order("created_at", { ascending: false }).range(from, to);
  if (sp.status && (REFERRAL_STATUSES as readonly string[]).includes(sp.status)) q = q.eq("status", sp.status);
  const t = searchTerm(sp.q);
  if (t) q = q.or(`full_name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%,city.ilike.%${t}%`);

  const [{ data, count }, { data: all }] = await Promise.all([q, supabase.from("referrals").select("status")]);
  const by = (s: string) => (all ?? []).filter((r) => r.status === s).length;

  return (
    <>
      <PageHeader title="Student referrals" description="Friends referred by students through their personal links. Rewards for students are handled outside the portal." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="All referrals" value={all?.length ?? 0} icon={Users} href="/admin/referrals" />
        <StatCard label="New" value={by("new")} icon={UserPlus} tone={by("new") ? "amber" : "brand"} hint="Not contacted yet" href="/admin/referrals?status=new" />
        <StatCard label="Contacted" value={by("contacted")} icon={PhoneCall} tone="violet" href="/admin/referrals?status=contacted" />
        <StatCard label="Joined" value={by("joined")} icon={Gift} tone="green" href="/admin/referrals?status=joined" />
      </div>
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Name, phone, email or city" filters={[
          { name: "status", label: "Status", options: REFERRAL_STATUSES.map((s) => ({ value: s, label: humanize(s) })) },
        ]} />
        {!data?.length ? <EmptyState icon={UserPlus} title="No referrals found" description="When a friend fills a student's referral form, it shows up here." /> : (
          <>
            <Table>
              <THead><TR><TH>Friend</TH><TH>Referred by</TH><TH>Interested in</TH><TH>Received</TH><TH>Status</TH><TH><span className="sr-only">Actions</span></TH></TR></THead>
              <TBody>
                {data.map((r) => (
                  <TR key={r.id}>
                    <TD>
                      <p className="font-semibold">{r.full_name}</p>
                      <p className="text-xs text-muted"><a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{r.phone}</a>{r.email && ` · ${r.email}`}{r.city && ` · ${r.city}`}</p>
                      {r.message && <p className="mt-1 max-w-xs text-xs text-slate-600">“{r.message}”</p>}
                      {r.admin_note && <p className="mt-1 max-w-xs text-xs text-brand-700">Note: {r.admin_note}</p>}
                    </TD>
                    <TD className="text-sm">
                      {r.students ? <Link href={`/students/${r.students.id}`} className="font-medium text-brand-700 hover:underline">{r.students.full_name}</Link> : "—"}
                      {r.students?.student_code && <p className="text-xs text-muted">{r.students.student_code}</p>}
                    </TD>
                    <TD className="text-sm">{r.courses?.name ?? <span className="text-muted">Not decided</span>}</TD>
                    <TD className="whitespace-nowrap text-sm">{formatDate(r.created_at)}</TD>
                    <TD><StatusBadge status={r.status} /></TD>
                    <TD className="text-right">
                      <Dialog title={`Update referral: ${r.full_name}`} trigger={<Button size="sm" variant="outline">Update</Button>}>
                        <ReferralUpdateForm id={r.id} status={r.status} note={r.admin_note} />
                      </Dialog>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/admin/referrals" />
          </>
        )}
      </Card>
    </>
  );
}
