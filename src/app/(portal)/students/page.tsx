import Link from "next/link";
import { OpenPanelIcon } from "@/app/(portal)/admin/panels/open-panel-button";
import { Download, UserPlus, Users } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions, courseOptions, pageParams, searchTerm } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, humanize, initials } from "@/lib/utils";
import { STUDENT_STATUSES } from "@/lib/validation";
import { accountStatus, invitationStatus, type AuthInfo } from "@/lib/accounts";

export const metadata = { title: "Students" };

type SP = { q?: string; status?: string; course?: string; batch?: string; page?: string; archived?: string };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireViewer("admin", "trainer");
  const sp = await searchParams;
  const supabase = await createClient();
  const { page, pageSize, from, to } = pageParams(sp);
  const [courses, batches] = await Promise.all([courseOptions(supabase, false), batchOptions(supabase, user)]);

  const join = sp.course || sp.batch ? "enrollments!inner" : "enrollments";
  let q = supabase
    .from("students")
    .select(`id, student_code, full_name, email, phone, status, admission_date, profile_id, invited_at, ${join}(status, batch_id, course_id, batches(code), courses(name))`, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  q = sp.archived === "1" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (sp.status) q = q.eq("status", sp.status);
  const scope = await previewScope(user); // admin preview of a mentor: the students they teach
  if (scope) q = q.in("id", scope.studentIds);
  if (sp.course) q = q.eq("enrollments.course_id", sp.course);
  if (sp.batch) q = q.eq("enrollments.batch_id", sp.batch);
  const t = searchTerm(sp.q);
  if (t) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,student_code.ilike.%${t}%,phone.ilike.%${t}%`);
  const { data, count, error } = await q;

  // Admins see each student's invitation / account status (from Supabase Auth via an admin-only function).
  const ids = (data ?? []).map((s) => s.profile_id).filter((x): x is string => !!x);
  const [authRows, profileRows] = user.role === "admin" && ids.length
    ? await Promise.all([
        supabase.rpc("admin_account_status").then((r) => r.data ?? []),
        supabase.from("profiles").select("id, is_active").in("id", ids).then((r) => r.data ?? []),
      ])
    : [[], []];
  const authInfo = new Map<string, AuthInfo>(authRows.map((r) => [r.profile_id, r]));
  const activeMap = new Map(profileRows.map((p) => [p.id, p]));
  const accountCell = (s: { profile_id: string | null; invited_at: string | null }) => {
    const auth = s.profile_id ? authInfo.get(s.profile_id) : null;
    const status = accountStatus(s.profile_id ? activeMap.get(s.profile_id) : null, auth);
    if (status === "active") return <span className="font-medium text-emerald-700">Active</span>;
    if (status === "inactive") return <span className="font-medium text-red-700">Disabled</span>;
    const inv = invitationStatus(s.invited_at, auth);
    return inv.label === "Sent" ? <span className="text-amber-700">Invited {formatDate(inv.at)}</span> : <span className="text-muted">Not invited</span>;
  };

  const exportQs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();

  return (
    <>
      <PageHeader
        title={user.role === "admin" ? "Students" : "My students"}
        description={user.role === "admin" ? "Search, filter and open any student's 360° profile." : "Students in the batches assigned to you."}
        actions={user.role === "admin" && (
          <>
            <Button asChild variant="outline"><a href={`/api/export/students?${exportQs}`}><Download /> Export CSV</a></Button>
            <Button asChild><Link href="/admin/students/new"><UserPlus /> Add student</Link></Button>
          </>
        )}
      />
      <Card>
        <FilterBar
          q={sp.q}
          placeholder="Name, student ID, email or phone"
          values={sp}
          filters={[
            { name: "status", label: "Status", options: STUDENT_STATUSES.map((s) => ({ value: s, label: humanize(s) })) },
            { name: "course", label: "Course", options: courses.map((c) => ({ value: c.id, label: c.name })) },
            { name: "batch", label: "Batch", options: batches.map((b) => ({ value: b.id, label: b.code })) },
            ...(user.role === "admin" ? [{ name: "archived", label: "Records", options: [{ value: "1", label: "Archived only" }] }] : []),
          ]}
        />
        {error ? <p className="p-6 text-sm text-red-600">Could not load students.</p> : !data?.length ? (
          <EmptyState icon={Users} title="No students found" description={sp.q || sp.status || sp.course || sp.batch ? "Try clearing the filters." : "Admitted students will appear here."} />
        ) : (
          <>
            <Table>
              <THead><TR><TH>Student</TH><TH>Student ID</TH><TH>Course / batch</TH><TH>Phone</TH><TH>Admitted</TH><TH>Status</TH><TH>Account</TH></TR></THead>
              <TBody>
                {data.map((s) => {
                  const en = (s.enrollments ?? []).find((e) => e.status === "active") ?? s.enrollments?.[0];
                  return (
                    <TR key={s.id}>
                      <TD>
                        <div className="flex items-center gap-2">
                          <Link href={`/students/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 font-semibold text-ink hover:text-brand-600">
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{initials(s.full_name)}</span>
                            <span className="min-w-0"><span className="block truncate">{s.full_name}</span><span className="block truncate text-xs font-normal text-muted">{s.email}</span></span>
                          </Link>
                          {/* Admins: open this student's panel in one click. */}
                          {user.role === "admin" && <OpenPanelIcon kind="student" id={s.id} name={s.full_name} />}
                        </div>
                      </TD>
                      <TD className="font-mono text-xs">{s.student_code}</TD>
                      <TD>{en ? <><span className="block">{en.courses?.name}</span><span className="text-xs text-muted">{en.batches?.code}</span></> : "—"}</TD>
                      <TD className="whitespace-nowrap">{s.phone}</TD>
                      <TD className="whitespace-nowrap">{formatDate(s.admission_date)}</TD>
                      <TD><StatusBadge status={s.status} /></TD>
                      <TD className="text-xs">{user.role === "admin" ? accountCell(s) : s.profile_id ? "Set up" : <span className="text-muted">Not set up</span>}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/students" />
          </>
        )}
      </Card>
    </>
  );
}
