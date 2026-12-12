import { CalendarOff, Plus } from "lucide-react";
import { requireTrainerPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction, Dialog } from "@/components/ui/client";
import { decideLeave } from "@/lib/actions/staff";
import { formatDate, humanize } from "@/lib/utils";
import { LeaveForm } from "../../admin/staff/leave-form";
import { StaffProfileForm } from "../../admin/staff/profile-form";

export const metadata = { title: "My leave & profile" };

export default async function MyStaffPage() {
  const user = await requireTrainerPage();
  const ro = user.preview; // admin preview: look, never change
  if (!user.trainerId) return <Card><EmptyState title="No mentor record is linked to this account" /></Card>;
  const supabase = await createClient();
  const [{ data: profile }, { data: leave }] = await Promise.all([
    supabase.from("staff_profiles").select("*").eq("trainer_id", user.trainerId).maybeSingle(),
    supabase.from("staff_leave").select("*").eq("trainer_id", user.trainerId).order("start_date", { ascending: false }).limit(50),
  ]);
  return (
    <>
      <PageHeader title="My leave & profile" description="Ask for leave and keep your teaching profile up to date. Only you and the admins see this."
        actions={!ro && <Dialog title="Ask for leave" description="An admin approves it. Classes on those days are reassigned by the admin." trigger={<Button><Plus /> Ask for leave</Button>}><LeaveForm /></Dialog>} />
      {ro && <div className="mb-4"><InfoNote tone="amber">Preview: only the mentor can ask for or cancel leave here. Approve leave under Staff &amp; Leave.</InfoNote></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="My leave" />
          {!leave?.length ? <EmptyState icon={CalendarOff} title="No leave requests" /> : (
            <ul className="divide-y divide-line">
              {leave.map((l) => (
                <li key={l.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                  <div>
                    <p className="font-medium">{humanize(l.kind)} · {formatDate(l.start_date)}{l.end_date !== l.start_date && ` to ${formatDate(l.end_date)}`} <StatusBadge status={l.status} /></p>
                    <p className="text-sm text-muted">{l.reason}</p>
                    {l.review_note && <p className="text-xs text-muted">Admin: {l.review_note}</p>}
                  </div>
                  {!ro && (l.status === "pending" || l.status === "approved") && <ConfirmAction action={decideLeave} fields={{ id: l.id, status: "cancelled" }} label="Cancel" title="Cancel this leave?" confirmLabel="Cancel leave" />}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Teaching profile" description="Employment details are kept by the academy." />
          <CardBody><fieldset disabled={ro} className="contents"><StaffProfileForm trainerId={user.trainerId} p={profile} admin={false} /></fieldset></CardBody>
        </Card>
      </div>
    </>
  );
}
