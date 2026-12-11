import Link from "next/link";
import { MailPlus, Smartphone, UserCog, UserPlus, Users } from "lucide-react";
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
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { AdminAccessButton, DeviceRequestButtons, ShareAccess, ToggleActive, type UserRow } from "./user-actions";
import { MentorForm } from "./mentor-form";
import { InviteForm } from "./invite-form";
import { JoinRequests } from "./join-requests";
import { OpenPanelName } from "../panels/open-panel-button";

export type SP = { tab?: string; q?: string; account?: string };
export const USER_SECTIONS = ["requests", "admins", "mentors", "students", "invites", "devices"] as const;
export type UserSection = (typeof USER_SECTIONS)[number];
export const sectionFrom = (v: string | undefined): UserSection => (USER_SECTIONS as readonly string[]).includes(v ?? "") ? (v as UserSection) : "students";
const SECTION_HINT: Record<UserSection, string> = {
  requests: "Share one link. People ask for access; you approve, choose Student, Mentor or Admin and set the password here.",
  admins: "People with full access to the portal. Invite admin turns an email into an admin account; they get a set-password link.",
  mentors: "Mentors get a Mentor ID and see only their batches. Invite them by email, or create the record first.",
  students: "Every student login. Invite one student, or add a whole class at once with Bulk add students.",
  invites: "Every portal account: who is invited, who has activated, and their username.",
  devices: "Students and mentors work on one device at a time. Allow or reject a new device here.",
};
export const SECTION_TITLE: Record<UserSection, string> = { requests: "Join requests", admins: "Admins", mentors: "Mentors", students: "Students", invites: "Invites & activation", devices: "Device requests" };
type Row = UserRow & { role: string; batches: string; invitation: ReturnType<typeof invitationStatus> };

const STATUS_LABEL: Record<AccountStatus, [string, Tone]> = {
  not_invited: ["Not invited", "gray"], invited: ["Invited", "amber"], active: ["Active", "green"], inactive: ["Inactive", "red"],
};
const LIMIT = 500;

/** User management, one section per URL (/admin/users/admins, /mentors, /students, /invites, /devices). */
export async function UsersView({ sp, tab }: { sp: SP; tab: UserSection }) {
  const user = await requireRole("admin");
  const supabase = await createClient();
  const t = searchTerm(sp.q);

  // Device data is read even on the student / mentor tabs (for the device line and the request count).
  const [{ data: statusRows, error: statusError }, batches, { data: deviceRows }, { data: requestRows }, { count: joinCount }] = await Promise.all([
    supabase.rpc("admin_account_status"),
    batchOptions(supabase, user),
    supabase.from("account_devices").select("profile_id, label, bound_at, last_seen_at"),
    supabase.from("device_requests").select("id, profile_id, label, created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(200),
    supabase.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const authInfo = new Map<string, AuthInfo>((statusRows ?? []).map((r) => [r.profile_id, r]));
  const devices = new Map((deviceRows ?? []).map((d) => [d.profile_id, d]));
  const deviceOf = (id: string | null) => {
    const d = id ? devices.get(id) : null;
    return d ? { label: d.label, boundAt: d.bound_at } : null;
  };
  const pending = requestRows ?? [];

  let rows: Row[] = [];
  let truncated = false;
  if (tab === "devices" || tab === "invites" || tab === "admins" || tab === "requests") {
    // handled below
  } else if (tab === "students") {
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
        username: s.profile_id ? (profiles.get(s.profile_id)?.username ?? null) : null, device: deviceOf(s.profile_id),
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
        username: m.profile_id ? (profiles.get(m.profile_id)?.username ?? null) : null, device: deviceOf(m.profile_id),
        batches: (m.batch_trainers ?? []).map((b) => b.batches?.code).filter(Boolean).join(", ") || "—",
        status: accountStatus(m.profile_id ? profiles.get(m.profile_id) : null, auth),
        invitation: invitationStatus(null, auth),
      };
    });
  }
  if (sp.account && sp.account in STATUS_LABEL) rows = rows.filter((r) => r.status === sp.account);

  const loginUrl = `${env.siteUrl}/login`;
  // Names for the device requests tab (only the accounts that have a request).
  type Requester = { id: string; full_name: string; email: string; role: string; username: string | null };
  const requesters = new Map<string, Requester>();
  if (tab === "devices" && pending.length) {
    const { data } = await supabase.from("profiles").select("id, full_name, email, role, username").in("id", [...new Set(pending.map((p) => p.profile_id))]);
    for (const p of data ?? []) requesters.set(p.id, p);
  }
  const canInvite = hasServiceRoleKey();

  // Invites tab: every portal account (all three roles), newest first, with its activation state.
  type InviteRow = { id: string; name: string; email: string; role: string; username: string | null; status: AccountStatus; invitedAt: string | null; activatedAt: string | null; noRecord: boolean };
  let invites: InviteRow[] = [];
  // Admins tab: how many admins still have access (the last one cannot be removed).
  let activeAdmins = 0;
  if (tab === "admins") {
    const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true);
    activeAdmins = count ?? 0;
  }
  if (tab === "invites" || tab === "admins") {
    let q = supabase.from("profiles")
      .select("id, full_name, email, role, username, is_active, created_at, students!students_profile_id_fkey(id), trainers!trainers_profile_id_fkey(id)")
      .order("created_at", { ascending: false }).limit(LIMIT);
    if (tab === "admins") q = q.eq("role", "admin");
    if (t) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,username.ilike.%${t}%`);
    const { data } = await q;
    const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : Boolean(v));
    invites = (data ?? []).map((p) => {
      const auth = authInfo.get(p.id);
      return {
        id: p.id, name: p.full_name || p.email, email: p.email, username: p.username ?? null,
        role: p.role === "trainer" ? "Mentor" : p.role === "admin" ? "Admin" : "Student",
        status: accountStatus(p, auth), invitedAt: auth?.invited_at ?? null,
        activatedAt: auth?.email_confirmed_at || auth?.last_sign_in_at ? (auth.last_sign_in_at ?? auth.email_confirmed_at) : null,
        noRecord: (p.role === "student" && !has(p.students)) || (p.role === "trainer" && !has(p.trainers)),
      };
    });
    if (sp.account && sp.account in STATUS_LABEL) invites = invites.filter((r) => r.status === sp.account);
  }
  const inviteRole = tab === "admins" ? "admin" : tab === "mentors" ? "mentor" : "student";
  const inviteLabel = tab === "admins" ? "Invite admin" : tab === "mentors" ? "Invite mentor" : tab === "students" ? "Invite student" : "Invite user";
  const inviteButton = canInvite
    ? <Dialog key={inviteRole} wide title={inviteLabel} description="Students and mentors get a username and password that works at once (or an activation email, if you choose). Admins always get an activation email." trigger={<Button><MailPlus /> {inviteLabel}</Button>}><InviteForm batches={batches} defaultRole={inviteRole} /></Dialog>
    : null;

  return (
    <>
      <PageHeader title={SECTION_TITLE[tab]} description={SECTION_HINT[tab]}
        actions={<div className="flex flex-wrap gap-2">
          {inviteButton}
          {canInvite && tab === "students" && (
            <Button asChild variant="outline"><Link href="/admin/users/bulk"><Users /> Bulk add students</Link></Button>
          )}
          {tab === "admins" || tab === "invites" || tab === "devices" || tab === "requests" ? null : tab === "mentors"
            ? <Dialog wide title="New mentor" description="A Mentor ID like BRI-M-2026-0001 is created automatically." trigger={<Button variant="outline"><UserPlus /> New mentor</Button>}><MentorForm batches={batches} canInvite={canInvite} /></Dialog>
            : <Button asChild variant="outline"><Link href="/admin/students/new"><UserPlus /> Full admission form</Link></Button>}
        </div>} />

      {statusError && (
        <div className="mb-4"><InfoNote tone="amber">Invitation status is unavailable until the latest database migration (<code>20261130000100_user_management.sql</code>) is applied. Accounts that exist are shown as &quot;Invited&quot; until then.</InfoNote></div>
      )}
      {!canInvite && <div className="mb-4"><InfoNote tone="amber">Invitations, reset emails and setup links need <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server.</InfoNote></div>}

      <div className="mb-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1" role="tablist">
        {USER_SECTIONS.map((k) => (
          <Link key={k} href={`/admin/users/${k}`} role="tab" aria-selected={tab === k}
            className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold", tab === k ? "bg-brand-700 text-white" : "text-muted hover:bg-brand-50")}>
            {SECTION_TITLE[k]}
            {k === "devices" && pending.length > 0 && <span className={cn("rounded-full px-1.5 text-xs", tab === k ? "bg-white text-brand-700" : "bg-amber-500 text-white")}>{pending.length}</span>}
            {k === "requests" && (joinCount ?? 0) > 0 && <span className={cn("rounded-full px-1.5 text-xs", tab === k ? "bg-white text-brand-700" : "bg-amber-500 text-white")}>{joinCount}</span>}
          </Link>
        ))}
      </div>

      {tab === "requests" ? (
        <JoinRequests batches={batches} canInvite={canInvite} />
      ) : tab === "invites" || tab === "admins" ? (
        <Card>
          <FilterBar q={sp.q} values={sp} placeholder="Name, username or email"
            filters={[{ name: "account", label: "Account", options: Object.entries(STATUS_LABEL).filter(([k]) => k !== "not_invited").map(([value, [label]]) => ({ value, label })) }]} />
          {!invites.length ? (
            <EmptyState icon={MailPlus} title={tab === "admins" ? "No admins found" : "No accounts yet"} description={sp.q || sp.account ? "Try clearing the filters." : `Use ${inviteLabel} to send someone an invitation.`} />
          ) : (
            <Table>
              <THead><TR><TH>Name</TH><TH>Role</TH><TH>Username</TH><TH>Status</TH><TH>Invited</TH><TH>Activated</TH>{tab === "admins" && <TH className="text-right">Access</TH>}</TR></THead>
              <TBody>
                {invites.map((r) => (
                  <TR key={r.id}>
                    <TD><p className="font-semibold">{r.name}</p><p className="text-xs text-muted">{r.email}</p>
                      {r.noRecord && <p className="mt-1 text-xs font-medium text-amber-700">No {r.role === "Mentor" ? "mentor" : "student"} record linked. Use Invite user with this email and role {r.role} to fix it.</p>}
                    </TD>
                    <TD>{r.role}</TD>
                    <TD className="font-mono text-xs">{r.username ?? "—"}</TD>
                    <TD><Badge tone={r.status === "active" ? "green" : STATUS_LABEL[r.status][1]}>{r.status === "active" ? "Activated" : r.status === "invited" ? "Waiting to activate" : STATUS_LABEL[r.status][0]}</Badge></TD>
                    <TD className="text-xs">{r.invitedAt ? formatDate(r.invitedAt) : "—"}</TD>
                    <TD className="text-xs">{r.activatedAt ? formatDateTime(r.activatedAt) : "—"}</TD>
                    {tab === "admins" && (
                      <TD className="text-right">
                        <AdminAccessButton profileId={r.id} name={r.name} active={r.status !== "inactive"} isMe={r.id === user.id} lastAdmin={activeAdmins <= 1} />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          <p className="border-t border-line p-4 text-xs text-muted">{tab === "admins" ? "Admins have full access to the portal. Invite only trusted staff. Any admin can remove another admin (they are signed out at once and can be restored later). You cannot remove yourself, and the last admin cannot be removed." : "Resend an invitation, send a reset link or switch access off from the Students or Mentors tab."}</p>
        </Card>
      ) : tab === "devices" ? (
        <Card>
          {!pending.length ? (
            <EmptyState icon={Smartphone} title="No device requests" description="When a student or mentor tries to sign in on a second phone or computer, the request appears here. Approving moves their account to the new device and signs the old one out." />
          ) : (
            <Table>
              <THead><TR><TH>Name</TH><TH>Current device</TH><TH>Wants to sign in on</TH><TH>Requested</TH><TH className="text-right">Decision</TH></TR></THead>
              <TBody>
                {pending.map((r) => {
                  const p = requesters.get(r.profile_id);
                  const cur = devices.get(r.profile_id);
                  return (
                    <TR key={r.id}>
                      <TD><p className="font-semibold">{p?.full_name || p?.email || "Unknown"}</p><p className="text-xs text-muted">{p?.username ?? p?.email}{p?.role === "trainer" ? " · Mentor" : ""}</p></TD>
                      <TD className="text-xs">{cur ? <>{cur.label}<span className="block text-muted">since {formatDate(cur.bound_at)}</span></> : "None"}</TD>
                      <TD className="text-xs font-semibold">{r.label}</TD>
                      <TD className="text-xs">{formatDateTime(r.created_at)}</TD>
                      <TD><DeviceRequestButtons requestId={r.id} /></TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
          <p className="border-t border-line p-4 text-xs text-muted">Only one device per student or mentor. Admin accounts are not limited. You can switch this rule off in Settings.</p>
        </Card>
      ) : (

      <Card>
        <FilterBar q={sp.q} values={sp} placeholder={tab === "students" ? "Name, Student ID or email" : "Name, Mentor ID or email"}
         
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
                    {/* Clicking the name opens the person's panel (read-only, logged). */}
                    <OpenPanelName kind={r.kind === "student" ? "student" : "trainer"} id={r.id} name={r.name} />
                    <p className="text-xs text-muted">{r.email}</p>
                  </TD>
                  <TD className="font-mono text-xs">{r.code ?? "—"}{r.username && <span className="block text-muted">{r.username}</span>}</TD>
                  <TD>{r.role}</TD>
                  <TD className="text-xs">{r.batches}</TD>
                  <TD>
                    <Badge tone={STATUS_LABEL[r.status][1]}>{STATUS_LABEL[r.status][0]}</Badge>
                    {r.device && <span className="mt-1 flex items-center gap-1 text-xs text-muted"><Smartphone className="size-3" />{r.device.label}</span>}
                  </TD>
                  <TD className="text-xs">{r.invitation.label}{r.invitation.at && <span className="block text-muted">{formatDate(r.invitation.at)}</span>}</TD>
                  <TD><div className="flex justify-end gap-2"><ShareAccess row={r} loginUrl={loginUrl} /><ToggleActive row={r} /></div></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        {truncated && <p className="border-t border-line p-4 text-xs text-muted">Showing the newest {LIMIT}. Search to find others.</p>}
      </Card>
      )}
    </>
  );
}

/** Active flag for every account with this role (one small query instead of a long id list). */
async function profileMap(supabase: Awaited<ReturnType<typeof createClient>>, role: "student" | "trainer") {
  // "*" keeps this working before the usernames migration adds its column.
  const { data } = await supabase.from("profiles").select("*").eq("role", role);
  return new Map((data ?? []).map((p) => [p.id, p]));
}
