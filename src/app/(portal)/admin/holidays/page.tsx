import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { cancelHolidaySessions, createHoliday, deleteHoliday } from "@/lib/actions/timetable";
import { formatDate, todayInAcademy } from "@/lib/utils";

export const metadata = { title: "Holidays" };

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ past?: string }> }) {
  const user = await requireRole("admin");
  const sp = await searchParams;
  const supabase = await createClient();
  const today = todayInAcademy();
  let q = supabase.from("holidays").select("id, holiday_date, name, notes, batches(code)").order("holiday_date", { ascending: !sp.past }).limit(200);
  q = sp.past ? q.lt("holiday_date", today) : q.gte("holiday_date", today);
  const [{ data: holidays }, batches] = await Promise.all([q, batchOptions(supabase, user)]);
  return (
    <>
      <PageHeader title="Holidays" description="No class can be booked on a holiday. Students see holidays on their calendar."
        actions={
          <Dialog title="Add holiday" trigger={<Button><Plus /> Add holiday</Button>}>
            <ActionForm action={createHoliday} resetOnSuccess>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Date" name="holiday_date" required><Input id="holiday_date" name="holiday_date" type="date" defaultValue={today} /></FormField>
                <FormField label="Applies to" name="batch_id"><Select id="batch_id" name="batch_id" defaultValue=""><option value="">Whole academy</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select></FormField>
              </div>
              <FormField label="Name" name="name" required><Input id="name" name="name" placeholder="e.g. Diwali" maxLength={120} /></FormField>
              <FormField label="Notes" name="notes"><Textarea id="notes" name="notes" maxLength={1000} /></FormField>
              <p className="text-xs text-muted">Classes already booked on that day are not changed. Use “Cancel classes” to cancel them and notify students. To announce it, post a Holiday notice on the notice board.</p>
              <div className="flex justify-end"><SubmitButton>Add holiday</SubmitButton></div>
            </ActionForm>
          </Dialog>
        } />
      <div className="mb-4 flex gap-3 text-sm">
        <a href="/admin/holidays" className={!sp.past ? "font-semibold text-brand-700" : "text-muted hover:text-ink"}>Upcoming</a>
        <a href="/admin/holidays?past=1" className={sp.past ? "font-semibold text-brand-700" : "text-muted hover:text-ink"}>Past</a>
      </div>
      <Card>
        {!holidays?.length ? <EmptyState icon={CalendarOff} title="No holidays" description="Add the academy's real holiday list. Nothing is added automatically." /> : (
          <Table>
            <THead><TR><TH>Date</TH><TH>Holiday</TH><TH>Applies to</TH><TH className="text-right">Actions</TH></TR></THead>
            <TBody>
              {holidays.map((h) => (
                <TR key={h.id}>
                  <TD className="whitespace-nowrap">{formatDate(h.holiday_date)}</TD>
                  <TD><span className="font-medium">{h.name}</span>{h.notes && <span className="block text-xs text-muted">{h.notes}</span>}</TD>
                  <TD>{h.batches ? <Badge tone="blue">{h.batches.code}</Badge> : <Badge>Whole academy</Badge>}</TD>
                  <TD className="text-right whitespace-nowrap">
                    <ConfirmAction action={cancelHolidaySessions} fields={{ id: h.id }} label="Cancel classes" title="Cancel the classes on this day?" description="Every scheduled class on this day (for this batch or the whole academy) is cancelled with the reason “Holiday”, and students are notified." confirmVariant="danger" confirmLabel="Cancel classes" />
                    <ConfirmAction action={deleteHoliday} fields={{ id: h.id }} label={<Trash2 className="size-4" />} size="icon" variant="ghost" title="Remove this holiday?" confirmVariant="danger" confirmLabel="Remove" />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <div className="mt-4"><InfoNote>The holiday list must come from the academy. The portal does not add public holidays by itself.</InfoNote></div>
    </>
  );
}
