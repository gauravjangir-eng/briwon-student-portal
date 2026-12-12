import { Megaphone, Pin, Plus, Trash2 } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { createAnnouncement, deleteAnnouncement } from "@/lib/actions/common";
import { formatDateTime, humanize, todayInAcademy } from "@/lib/utils";
import { NOTICE_CATEGORIES } from "@/lib/erp-validation";
import { MarkRead } from "./mark-read";

export const metadata = { title: "Announcements" };

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const user = await requireViewer();
  const sp = await searchParams;
  const supabase = await createClient();
  const staff = user.role !== "student";
  const scope = await previewScope(user);
  let q = supabase.from("announcements").select("*, batches(code)").order("is_pinned", { ascending: false }).order("published_at", { ascending: false }).limit(50);
  if (scope) { // admin preview: the notices this student or mentor can see (same rule as the database)
    const nowIso = new Date().toISOString();
    const group = user.role === "student" ? "students" : "trainers";
    q = q.lte("published_at", nowIso).or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .or(`audience.eq.all,audience.eq.${group},and(audience.eq.batch,batch_id.in.(${scope.batchIds.join(",")})),created_by.eq.${user.id}`);
  }
  if (sp.category && (NOTICE_CATEGORIES as readonly string[]).includes(sp.category)) q = q.eq("category", sp.category);
  const [{ data }, batches] = await Promise.all([q, staff ? batchOptions(supabase, user) : Promise.resolve([])]);
  const ids = (data ?? []).map((a) => a.id);
  const { data: reads } = ids.length ? await supabase.from("announcement_reads").select("announcement_id, profile_id").in("announcement_id", ids) : { data: [] };
  const readByMe = new Set((reads ?? []).filter((r) => r.profile_id === user.id).map((r) => r.announcement_id));
  const readCount = (id: string) => (reads ?? []).filter((r) => r.announcement_id === id).length;
  const now = Date.now();
  const unseen = ids.filter((id) => !readByMe.has(id) && new Date(data!.find((a) => a.id === id)!.published_at).getTime() <= now);
  return (
    <>
      <PageHeader title="Announcements" description="News and updates from Briwon Academy."
        actions={staff && !user.preview && (
          <Dialog wide title="New announcement" description="Everyone in the audience receives an in-app notification." trigger={<Button><Plus /> New announcement</Button>}>
            <ActionForm action={createAnnouncement} resetOnSuccess>
              <FormField label="Title" name="title" required><Input id="title" name="title" /></FormField>
              <FormField label="Message" name="body" required><Textarea id="body" name="body" className="min-h-32" /></FormField>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Type" name="category">
                  <Select id="category" name="category" defaultValue="general">{NOTICE_CATEGORIES.map((c) => <option key={c} value={c}>{c === "batch" ? "Batch notice" : humanize(c)}</option>)}</Select>
                </FormField>
                <FormField label="Publish on (optional)" name="publish_date" hint="Leave empty to publish now"><Input id="publish_date" name="publish_date" type="date" min={todayInAcademy()} /></FormField>
                <FormField label="at" name="publish_time"><Input id="publish_time" name="publish_time" type="time" /></FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Audience" name="audience">
                  <Select id="audience" name="audience" defaultValue={user.role === "admin" ? "all" : "batch"}>
                    {user.role === "admin" && <><option value="all">Everyone</option><option value="students">All students</option><option value="trainers">All trainers</option></>}
                    <option value="batch">One batch</option>
                  </Select>
                </FormField>
                <FormField label="Batch" name="batch_id" hint="For batch announcements"><Select id="batch_id" name="batch_id" defaultValue=""><option value="">—</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</Select></FormField>
                <FormField label="Expires" name="expires_at"><Input id="expires_at" name="expires_at" type="date" /></FormField>
              </div>
              {user.role === "admin" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_pinned" className="size-4 accent-brand-700" /> Pin to top</label>}
              <div className="flex justify-end"><SubmitButton>Publish</SubmitButton></div>
            </ActionForm>
          </Dialog>
        )} />
      {!user.preview && <MarkRead ids={unseen} />}
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <a href="/announcements" className={!sp.category ? "rounded-full bg-brand-600 px-3 py-1 font-semibold text-white" : "rounded-full border border-line px-3 py-1 hover:bg-brand-50"}>All</a>
        {NOTICE_CATEGORIES.map((c) => <a key={c} href={`/announcements?category=${c}`} className={sp.category === c ? "rounded-full bg-brand-600 px-3 py-1 font-semibold text-white" : "rounded-full border border-line px-3 py-1 hover:bg-brand-50"}>{c === "batch" ? "Batch notices" : humanize(c)}</a>)}
      </div>
      {!data?.length ? <Card><EmptyState icon={Megaphone} title="No announcements" /></Card> : (
        <div className="space-y-4">
          {data.map((a) => (
            <Card key={a.id}>
              <CardBody>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-lg font-bold">{a.is_pinned && <Pin className="size-4 text-brand-400" aria-label="Pinned" />}{a.title}</h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">{formatDateTime(a.published_at)} <Badge tone="blue">{a.audience === "batch" ? a.batches?.code : humanize(a.audience)}</Badge>
                      {a.category !== "general" && <Badge tone="violet">{a.category === "batch" ? "Batch notice" : humanize(a.category)}</Badge>}
                      {new Date(a.published_at).getTime() > now && <Badge tone="amber">Scheduled</Badge>}
                      {!readByMe.has(a.id) && new Date(a.published_at).getTime() <= now && a.created_by !== user.id && <Badge tone="green">New</Badge>}
                      {(user.role === "admin" || a.created_by === user.id) && <span>· seen by {readCount(a.id)}</span>}</p>
                  </div>
                  {!user.preview && (user.role === "admin" || a.created_by === user.id) && <ConfirmAction action={deleteAnnouncement} fields={{ id: a.id }} label={<Trash2 className="size-4" />} size="icon" variant="ghost" title="Delete this announcement?" confirmVariant="danger" confirmLabel="Delete" />}
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{a.body}</p>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
