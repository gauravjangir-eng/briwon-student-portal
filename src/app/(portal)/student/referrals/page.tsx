import { Gift, UserPlus } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { referralLink } from "@/lib/referrals";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorNote, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { ShareLink } from "./share-link";

export const metadata = { title: "Refer a friend" };

export default async function MyReferrals() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  // Admin preview: read that student's code and referrals (admins may read them) instead of creating one.
  const [{ data: code, error }, { data: rows }] = user.preview
    ? await Promise.all([
      supabase.from("referral_codes").select("code").eq("student_id", user.studentId).maybeSingle().then((r) => ({ data: r.data?.code ?? null, error: r.error })),
      supabase.from("referrals").select("id, full_name, status, created_at, courses(name)").eq("referrer_student_id", user.studentId).order("created_at", { ascending: false }).limit(200)
        .then((r) => ({ data: (r.data ?? []).map((x) => ({ id: x.id, full_name: x.full_name, course_name: x.courses?.name ?? null, status: x.status, created_at: x.created_at })) })),
    ])
    : await Promise.all([supabase.rpc("my_referral_code"), supabase.rpc("my_referrals")]);
  const list = rows ?? [];
  const joined = list.filter((r) => r.status === "joined").length;

  return (
    <>
      <PageHeader title="Refer a friend" description="Share your personal link. When a friend fills the form, the Briwon team contacts them and you can follow the progress here." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Your referral link" description="Anyone who opens this link sees a short form. Their details reach the academy with your name attached." />
          <CardBody>
            {user.preview && !code ? <p className="text-sm text-muted">This student has not opened their referral page yet, so they have no link.</p> : code && !error ? <ShareLink link={referralLink(env.siteUrl, code)} name={user.fullName} /> : <ErrorNote message="Your referral link could not be loaded. Please refresh the page." />}
          </CardBody>
        </Card>
        <div className="grid gap-4">
          <StatCard label="Friends referred" value={list.length} icon={UserPlus} />
          <StatCard label="Joined Briwon" value={joined} icon={Gift} tone="green" />
        </div>
      </div>
      <Card className="mt-6">
        <CardHeader title="My referrals" />
        {!list.length ? <EmptyState icon={UserPlus} title="No referrals yet" description="Share your link on WhatsApp with friends who want to learn." /> : (
          <Table>
            <THead><TR><TH>Friend</TH><TH>Course</TH><TH>Referred on</TH><TH>Status</TH></TR></THead>
            <TBody>
              {list.map((r) => (
                <TR key={r.id}>
                  <TD className="font-medium">{r.full_name}</TD>
                  <TD className="text-sm">{r.course_name ?? <span className="text-muted">Not decided</span>}</TD>
                  <TD className="whitespace-nowrap text-sm">{formatDate(r.created_at)}</TD>
                  <TD><StatusBadge status={r.status} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
