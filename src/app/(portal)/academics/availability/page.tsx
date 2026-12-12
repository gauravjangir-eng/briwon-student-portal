import { Clock, Plus, Trash2 } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { FilterBar } from "@/components/ui/filter-bar";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select } from "@/components/ui/input";
import { addAvailability, removeAvailability } from "@/lib/actions/timetable";
import { WEEKDAYS } from "@/lib/erp-validation";

export const metadata = { title: "Mentor availability" };

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ trainer?: string }> }) {
  const user = await requireViewer("admin", "trainer");
  const sp = await searchParams;
  const supabase = await createClient();
  const isAdmin = user.role === "admin";
  const { data: trainers } = isAdmin ? await supabase.from("trainers").select("id, full_name, trainer_code").eq("status", "active").order("full_name") : { data: [] };
  const trainerId = isAdmin ? (sp.trainer ?? trainers?.[0]?.id) : user.trainerId;
  const { data: slots } = trainerId
    ? await supabase.from("trainer_availability").select("id, weekday, start_time, end_time, note").eq("trainer_id", trainerId).order("weekday").order("start_time")
    : { data: [] };
  const name = isAdmin ? trainers?.find((t) => t.id === trainerId)?.full_name : user.fullName;

  return (
    <>
      <PageHeader title="Mentor availability" description="Weekly hours when a mentor can take classes. The scheduler warns when a class falls outside them."
        actions={trainerId && (
          <Dialog title="Add available hours" trigger={<Button><Plus /> Add hours</Button>}>
            <ActionForm action={addAvailability} resetOnSuccess>
              <input type="hidden" name="trainer_id" value={trainerId} />
              <FormField label="Day" name="weekday" required><Select id="weekday" name="weekday" defaultValue="1">{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="From" name="start_time" required><Input id="start_time" name="start_time" type="time" defaultValue="10:00" /></FormField>
                <FormField label="To" name="end_time" required><Input id="end_time" name="end_time" type="time" defaultValue="18:00" /></FormField>
              </div>
              <FormField label="Note" name="note"><Input id="note" name="note" maxLength={200} /></FormField>
              <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
            </ActionForm>
          </Dialog>
        )} />
      {isAdmin && !!trainers?.length && <Card className="mb-4"><FilterBar values={{ trainer: trainerId ?? undefined }} placeholder="(choose a mentor)" filters={[{ name: "trainer", label: "Mentor", options: trainers.map((t) => ({ value: t.id, label: `${t.full_name}${t.trainer_code ? ` · ${t.trainer_code}` : ""}` })) }]} /></Card>}
      {!trainerId ? <Card><EmptyState icon={Clock} title={isAdmin ? "No active mentors" : "Your mentor record is not linked"} description={isAdmin ? "Add a mentor first." : "Ask the admin to link your account to your mentor record."} /></Card> : (
        <Card>
          <CardHeader title={name ?? "Mentor"} description="Not set = availability unknown; classes are still only blocked by real clashes." />
          {!slots?.length ? <EmptyState icon={Clock} title="No hours added yet" /> : (
            <ul className="divide-y divide-line">
              {slots.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span><b className="inline-block w-28">{WEEKDAYS[s.weekday]}</b>{s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}{s.note && <span className="text-muted"> · {s.note}</span>}</span>
                  <ConfirmAction action={removeAvailability} fields={{ id: s.id }} label={<Trash2 className="size-4" />} size="icon" variant="ghost" title="Remove these hours?" confirmVariant="danger" confirmLabel="Remove" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <div className="mt-4"><InfoNote>Double-booking is blocked by the database: a mentor or a classroom cannot have two classes at the same time.</InfoNote></div>
    </>
  );
}
