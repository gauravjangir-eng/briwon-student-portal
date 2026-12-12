import { CalendarHeart, MapPin, Plus, Users, Video } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { registerForEvent, saveEvent, setEventStatus } from "@/lib/actions/events";
import { EVENT_KINDS } from "@/lib/erp-validation";
import { formatDate, formatDateTime, formatTime, humanize, todayInAcademy } from "@/lib/utils";

export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ past?: string }> }) {
  const user = await requireViewer();
  const sp = await searchParams;
  const supabase = await createClient();
  const isAdmin = user.role === "admin";
  const now = new Date().toISOString();
  let q = supabase.from("academy_events").select("*, batches(code)").limit(100);
  const scope = await previewScope(user); // admin preview: published events for their batches only
  if (scope) q = q.neq("status", "draft").or(`batch_id.is.null,batch_id.in.(${scope.batchIds.join(",")})`);
  q = sp.past ? q.lt("ends_at", now).order("starts_at", { ascending: false }) : q.gte("ends_at", now).order("starts_at");
  const [{ data: events }, batches] = await Promise.all([q, isAdmin ? batchOptions(supabase, user) : Promise.resolve([])]);
  const ids = (events ?? []).map((e) => e.id);
  const [{ data: seats }, { data: mine }, { data: registrants }] = await Promise.all([
    ids.length ? supabase.rpc("event_seat_counts", { p_events: ids }) : Promise.resolve({ data: [] as { event_id: string; registered: number }[] }),
    ids.length ? supabase.from("event_registrations").select("event_id, status").eq("profile_id", user.id).in("event_id", ids) : Promise.resolve({ data: [] as { event_id: string; status: string }[] }),
    isAdmin && ids.length ? supabase.from("event_registrations").select("event_id, registered_at, profiles(full_name, role)").eq("status", "registered").in("event_id", ids).order("registered_at") : Promise.resolve({ data: [] as never[] }),
  ]);
  const seatsBy = new Map((seats ?? []).map((s) => [s.event_id, s.registered]));
  const mineBy = new Map((mine ?? []).map((m) => [m.event_id, m.status]));

  return (
    <>
      <PageHeader title="Workshops & events" description="Academy workshops, seminars and events. Register where a seat is needed."
        actions={isAdmin && (
          <Dialog wide title="New event" description="Save as a draft until the details are confirmed. Publishing notifies the audience." trigger={<Button><Plus /> New event</Button>}>
            <ActionForm action={saveEvent} resetOnSuccess>
              <FormField label="Title" name="title" required><Input id="title" name="title" maxLength={150} /></FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Type" name="kind" required><Select id="kind" name="kind" defaultValue="workshop">{EVENT_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></FormField>
                <FormField label="Audience" name="batch_id"><Select id="batch_id" name="batch_id" defaultValue=""><option value="">Whole academy</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select></FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Date" name="date" required><Input id="date" name="date" type="date" defaultValue={todayInAcademy()} /></FormField>
                <FormField label="Starts" name="start_time" required><Input id="start_time" name="start_time" type="time" defaultValue="11:00" /></FormField>
                <FormField label="Ends" name="end_time" required><Input id="end_time" name="end_time" type="time" defaultValue="13:00" /></FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Venue" name="location"><Input id="location" name="location" maxLength={200} /></FormField>
                <FormField label="Online link" name="meeting_url"><Input id="meeting_url" name="meeting_url" type="url" placeholder="https://" /></FormField>
              </div>
              <FormField label="Description" name="description"><Textarea id="description" name="description" maxLength={5000} /></FormField>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="registration_required" className="size-4 accent-brand-700" /> Registration required</label>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Seats (optional)" name="capacity"><Input id="capacity" name="capacity" type="number" min={1} max={5000} /></FormField>
                <FormField label="Registration closes" name="registration_deadline"><Input id="registration_deadline" name="registration_deadline" type="date" /></FormField>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" className="size-4 accent-brand-700" /> Publish now (otherwise saved as a draft)</label>
              <div className="flex justify-end"><SubmitButton>Save event</SubmitButton></div>
            </ActionForm>
          </Dialog>
        )} />
      <div className="mb-4 flex gap-3 text-sm">
        <a href="/events" className={!sp.past ? "font-semibold text-brand-700" : "text-muted hover:text-ink"}>Upcoming</a>
        <a href="/events?past=1" className={sp.past ? "font-semibold text-brand-700" : "text-muted hover:text-ink"}>Past</a>
      </div>
      {!events?.length ? <Card><EmptyState icon={CalendarHeart} title={sp.past ? "No past events" : "No upcoming events"} description={isAdmin ? "Create an event when the academy confirms one." : "Events appear here when the academy publishes them."} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((e) => {
            const taken = seatsBy.get(e.id) ?? 0;
            const registered = mineBy.get(e.id) === "registered";
            const closed = new Date(e.starts_at) <= new Date() || (e.registration_deadline && new Date(e.registration_deadline) < new Date());
            const full = e.capacity != null && taken >= e.capacity;
            const people = (registrants ?? []).filter((r: { event_id: string }) => r.event_id === e.id) as { event_id: string; registered_at: string; profiles: { full_name: string; role: string } | null }[];
            return (
              <Card key={e.id}>
                <CardBody>
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="violet">{humanize(e.kind)}</Badge>{e.status !== "published" && <StatusBadge status={e.status} />}<Badge tone="blue">{e.batches?.code ?? "Whole academy"}</Badge></div>
                  <h2 className="mt-2 text-lg font-bold">{e.title}</h2>
                  <p className="mt-1 text-sm text-muted">{formatDate(e.starts_at)}, {formatTime(e.starts_at)}–{formatTime(e.ends_at)}</p>
                  {e.location && <p className="mt-1 flex items-center gap-1 text-sm"><MapPin className="size-4" />{e.location}</p>}
                  {e.meeting_url && e.status === "published" && <a href={e.meeting_url} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-sm text-brand-700 hover:underline"><Video className="size-4" />Online link</a>}
                  {e.description && <p className="mt-3 whitespace-pre-wrap text-sm">{e.description}</p>}
                  {e.registration_required && (
                    <p className="mt-3 flex items-center gap-1 text-sm"><Users className="size-4" />{taken} registered{e.capacity ? ` of ${e.capacity} seats` : ""}{e.registration_deadline && <span className="text-muted"> · closes {formatDateTime(e.registration_deadline)}</span>}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {e.status === "published" && e.registration_required && !user.preview && (registered
                      ? <ConfirmAction action={registerForEvent} fields={{ id: e.id, cancel: "1" }} label="Cancel my registration" title="Cancel your registration?" size="md" />
                      : !closed && !full ? <ConfirmAction action={registerForEvent} fields={{ id: e.id, cancel: "0" }} label="Register" title={`Register for ${e.title}?`} size="md" variant="primary" confirmLabel="Register" />
                      : <Badge>{full ? "Full" : "Registration closed"}</Badge>)}
                    {registered && <Badge tone="green">You are registered</Badge>}
                    {isAdmin && e.status === "draft" && <ConfirmAction action={setEventStatus} fields={{ id: e.id, status: "published" }} label="Publish" title="Publish this event?" description="Everyone in the audience is notified." size="md" variant="primary" confirmLabel="Publish" />}
                    {isAdmin && e.status === "published" && <ConfirmAction action={setEventStatus} fields={{ id: e.id, status: "cancelled" }} label="Cancel event" title="Cancel this event?" description="Everyone in the audience is notified." size="md" variant="ghost" confirmVariant="danger" confirmLabel="Cancel event" />}
                    {isAdmin && e.registration_required && (
                      <Dialog title={`Registrations · ${e.title}`} trigger={<Button variant="outline">View registrations ({people.length})</Button>}>
                        {!people.length ? <p className="text-sm text-muted">No registrations yet.</p> : <ol className="list-decimal space-y-1 pl-5 text-sm">{people.map((p, i) => <li key={i}>{p.profiles?.full_name ?? "—"} <span className="text-muted">· {p.profiles?.role === "trainer" ? "Mentor" : humanize(p.profiles?.role)} · {formatDateTime(p.registered_at)}</span></li>)}</ol>}
                      </Dialog>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
