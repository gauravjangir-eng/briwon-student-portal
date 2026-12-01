import Link from "next/link";
import { UserCog, UserPlus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { batchOptions, searchTerm } from "@/lib/queries";
import { accountStatus, invitationStatus, type AccountStatus, type AuthInfo } from "@/lib/accounts";
import { Card } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { cn, formatDate } from "@/lib/utils";
import { ShareAccess, ToggleActive, type UserRow } from "./user-actions";
import { MentorForm } from "./mentor-form";

export const metadata = { title: "User management" };

type SP = { tab?: string; q?: string; account?: string };
type Row = UserRow & { role: string; batches: string; invitation: ReturnType<typeof invitationStatus> };

const STATUS_LABEL: Record<AccountStatus, [string, Tone]> = {
  not_invited: ["Not invited", "gray"], invited: ["Invited", "amber"], active: ["Active", "green"], inactive: ["Inactive", "red"],
};
const LIMIT = 500;

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireRole("admin");
  const sp = await searchParams;
  const tab = sp.tab === "mentors" ? "mentors" : "students";
  const supabase = await createClient();
  const t = searchTerm(sp.q);

  const [{ data: statusRows, error: statusError }, batches] = await Promise.all([
    supabase.rpc("admin_account_status"),
    batchOptions(supabase, user),
  ]);
  const authInfo = new Map<string, AuthInfo>((statusRows ?? []).map((r) => [r.profile_id, r]));

  let rows: Row[] = [];
  let truncated = false;
  if (tab === "students") {
    let q = supabase.from("students")
      .select("id, student_code, full_name, email, profile_id, invited_at, enrollments(status, batches(code))")
      .is("archived_at", null).order("created_at", { ascending: false }).limit(LIMIT + 1);
    if (t) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,student_code.ilike.%${t}%`);
    const { data } = await q;
    truncated = (data?.length ?? 0) > LIMIT;
    const list = (data ?? []).slice(0, LIMIT);
    const profiles = await profileMap(supabase, "student");
    rows = list.map((s) => {
      const auth = s.profile_id ? authInfo.get(s.profile_id) : null;
      const en = s.enrollments?.find((e) => e.status === "active") ?? s.enrollments?.[0];
      return {
        kind: "student", id: s.id, profileId: s.profile_id, name: s.full_name, email: s.email, code: s.student_code, role: "Student",
        batches: en?.batches?.code ?? "—",
        status: accountStatus(s.profile_id ? profiles.get(s.profile_id) : null, auth),
        invitation: invitationStatus(s.invited_at, auth),
      };
    });
  } else {
    let q = supabase.from("trainers")
      .select("id, trainer_code, full_name, email, profile_id, batch_trainers(batches(code, status))")
      .order("full_name").limit(LIMIT + 1);
    if (t) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,trainer_code.ilike.%${t}%`);
    const { data } = await q;
    truncated = (data?.length ?? 0) > LIMIT;
    const list = (data ?? []).slice(0, LIMIT);
    const profiles = await profileMap(supabase, "trainer");
    rows = list.map((m) => {
      const auth = m.profile_id ? authInfo.get(m.profile_id) : null;
      return {
        kind: "mentor", id: m.id, profileId: m.profile_id, name: m.full_name, email: m.email, code: m.trainer_code, role: "Mentor",
        batches: (m.batch_trainers ?? []).map((b) => b.batches?.code).filter(Boolean).join(", ") || "—",
        status: accountStatus(m.profile_id ? profiles.get(m.profile_id) : null, auth),
        invitation: invitationStatus(null, auth),
      };
    });
  }
  if (sp.account && sp.account in STATUS_LABEL) rows = rows.filter((r) => r.status === sp.account);

  const loginUrl = `${env.siteUrl}/login`;
  const canInvite = hasServiceRoleKey();

  return (
    <>
      <PageHeader title="User management" description="Portal accounts for students and mentors. Passwords are never shown; people set their own through a secure link."
        actions={tab === "students"
          ? <Button asChild><Link href="/admin/students/new"><UserPlus /> New student</Link></Button>
          : <Dialog wide title="New mentor" description="A Mentor ID like BRI-M-2026-0001 is created automatically." trigger={<Button><UserPlus /> New mentor</Button>}><MentorForm batches={batches} canInvite={canInvite} /></Dialog>} />

      {statusError && (
        <div className="mb-4"><InfoNote tone="amber">Invitation status is unavailable until the latest database migration (<code>20261130000100_user_management.sql</code>) is applied. Accounts that exist are shown as &quot;Invited&quot; until then.</InfoNote></div>
      )}
      {!canInvite && <div className="mb-4"><InfoNote tone="amber">Invitations, reset emails and setup links need <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server.</InfoNote></div>}

      <div className="mb-4 flex gap-1 rounded-xl border border-line bg-white p-1 w-fit" role="tablist">
        {(["students", "mentors"] as const).map((k) => (
          <Link key={k} href={`/admin/users?tab=${k}`} role="tab" aria-selected={tab === k}
            className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold", tab === k ? "bg-brand-700 text-white" : "text-muted hover:bg-brand-50")}>
            {k === "students" ? "Students" : "Mentors"}
          </Link>
        ))}
      </div>

      <Card>
        <FilterBar q={sp.q} values={sp} placeholder={tab === "students" ? "Name, Student ID or email" : "Name, Mentor ID or email"}
          extra={<input type="hidden" name="tab" value={tab} />}
          filters={[{ name: "account", label: "Account", options: Object.entries(STATUS_LABEL).map(([value, [label]]) => ({ value, label })) }]} />
        {!rows.length ? (
          <EmptyState icon={UserCog} title={tab === "students" ? "No students found" : "No mentors found"}
            description={sp.q || sp.account ? "Try clearing the filters." : tab === "students" ? "Admit a student to create their record and invitation." : "Create a mentor and assign their batches."} />
        ) : (
          <Table>
            <THead><TR><TH>Name</TH><TH>{tab === "students" ? "Student ID" : "Mentor ID"}</TH><TH>Role</TH><TH>{tab === "students" ? "Batch" : "Batches"}</TH><TH>Account</TH><TH>Invitation</TH><TH className="text-right">Actions</TH></TR></THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD>
                    {r.kind === "student"
                      ? <Link href={`/students/${r.id}`} className="font-semibold text-ink hover:text-brand-600">{r.name}</Link>
                      : <p className="font-semibold">{r.name}</p>}
                    <p className="text-xs text-muted">{r.email}</p>
                  </TD>
                  <TD className="font-mono text-xs">{r.code ?? "—"}</TD>
                  <TD>{r.role}</TD>
                  <TD className="text-xs">{r.batches}</TD>
                  <TD><Badge tone={STATUS_LABEL[r.status][1]}>{STATUS_LABEL[r.status][0]}</Badge></TD>
                  <TD className="text-xs">{r.invitation.label}{r.invitation.at && <span className="block text-muted">{formatDate(r.invitation.at)}</span>}</TD>
                  <TD><div className="flex justify-end gap-2"><ShareAccess row={r} loginUrl={loginUrl} /><ToggleActive row={r} /></div></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        {truncated && <p className="border-t border-line p-4 text-xs text-muted">Showing the newest {LIMIT}. Search to find others.</p>}
      </Card>
    </>
  );
}

/** Active flag for every account with this role (one small query instead of a long id list). */
async function profileMap(supabase: Awaited<ReturnType<typeof createClient>>, role: "student" | "trainer") {
  const { data } = await supabase.from("profiles").select("id, is_active").eq("role", role);
  return new Map((data ?? []).map((p) => [p.id, p]));
}
