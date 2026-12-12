import { notFound } from "next/navigation";
import { Download, ExternalLink, Upload } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList, EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { deleteLibraryItem, reviewLibraryItem, uploadLibraryVersion } from "@/lib/actions/library";
import { formatDateTime, humanize } from "@/lib/utils";
import { LibraryItemForm } from "../item-form";
import { libraryOptions } from "../options";

export const metadata = { title: "Library item" };

const kb = (n: number | null) => (n == null ? "—" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function LibraryItemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireViewer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: item } = await supabase.from("library_items").select("*, courses(code, name), modules(title), batches(code)").eq("id", id).maybeSingle();
  if (!item) notFound();
  const staff = user.role !== "student";
  const isAdmin = user.role === "admin";
  const mine = item.uploaded_by === user.id;
  const canEdit = isAdmin || (mine && ["draft", "pending_approval"].includes(item.status));
  const [{ data: versions }, { data: downloads }, opts] = await Promise.all([
    staff ? supabase.from("library_item_versions").select("version, file_name, file_size, file_path, change_note, created_at").eq("item_id", id).order("version", { ascending: false }) : Promise.resolve({ data: [] }),
    isAdmin || mine ? supabase.from("library_downloads").select("created_at, version, profiles(full_name, role)").eq("item_id", id).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
    canEdit ? libraryOptions(supabase, user) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader title={item.title} back={{ href: "/library", label: "Library" }}
        description={<span className="flex flex-wrap items-center gap-2"><Badge>{humanize(item.category)}</Badge>{staff && <StatusBadge status={item.status} />}{item.tags.map((t) => <span key={t} className="text-xs text-muted">#{t}</span>)}</span>}
        actions={item.status === "published" || staff ? (
          <a href={`/api/library/${item.id}`} target="_blank" rel="noopener"><Button>{item.source === "link" ? <><ExternalLink /> Open link</> : <><Download /> Open file</>}</Button></a>
        ) : null} />
      {item.status === "draft" && item.review_note && staff && <div className="mb-4"><InfoNote tone="amber">Sent back by an admin: {item.review_note}</InfoNote></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardBody>
            {item.description ? <p className="whitespace-pre-line text-sm">{item.description}</p> : <p className="text-sm text-muted">No description.</p>}
            <div className="mt-4">
              <DescriptionList items={[
                ["Course", item.courses ? `${item.courses.code} · ${item.courses.name}` : "All courses"],
                ["Module", item.modules?.title ?? "—"],
                ["Batch", item.batches?.code ?? "Every batch"],
                ["Type", item.source === "link" ? "External link" : `${item.file_name ?? "File"} (${kb(item.file_size)})`],
                ...(staff ? [["Version", `v${item.version}`], ["Opened", `${item.download_count} times`], ["Added by", item.uploaded_by_name ?? "—"],
                  ["Published", item.published_at ? formatDateTime(item.published_at) : "—"]] as [string, string][] : []),
              ]} />
            </div>
          </CardBody>
        </Card>
        {staff && (
          <Card>
            <CardHeader title="Actions" />
            <CardBody className="flex flex-col gap-2">
              {canEdit && opts && (
                <Dialog wide title="Edit item" trigger={<Button variant="outline">Edit details</Button>}>
                  <LibraryItemForm id={item.id} item={item} isAdmin={isAdmin} {...opts} />
                </Dialog>
              )}
              {canEdit && item.source === "file" && (
                <Dialog title="Upload a new version" description="The current file stays in the version history." trigger={<Button variant="outline"><Upload /> New version</Button>}>
                  <ActionForm action={uploadLibraryVersion}>
                    <input type="hidden" name="item_id" value={item.id} />
                    <FormField label="File" name="file" required><Input id="vfile" name="file" type="file" className="py-1.5" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg,.webp" data-bucket="library-files" data-folder="{item_id}" data-allowed="pdf,docx,doc,pptx,ppt,zip,txt,png,jpg,webp" /></FormField>
                    <FormField label="What changed" name="note"><Input id="note" name="note" maxLength={300} /></FormField>
                    <div className="flex justify-end"><SubmitButton>Upload</SubmitButton></div>
                  </ActionForm>
                </Dialog>
              )}
              {isAdmin && item.status !== "published" && <ConfirmAction action={reviewLibraryItem} fields={{ item_id: item.id, decision: "published" }} label="Publish" variant="primary" size="md" title="Publish this item?" description="Students of the chosen course (or all students) can open it." confirmLabel="Publish" />}
              {isAdmin && item.status === "pending_approval" && <ConfirmAction action={reviewLibraryItem} fields={{ item_id: item.id, decision: "draft" }} label="Send back" size="md" title="Send back to the mentor?" reasonField={{ name: "note", label: "What needs to change" }} confirmLabel="Send back" />}
              {isAdmin && item.status === "published" && <ConfirmAction action={reviewLibraryItem} fields={{ item_id: item.id, decision: "archived" }} label="Archive" size="md" title="Archive this item?" description="Students no longer see it. The file and history are kept." confirmLabel="Archive" />}
              {(isAdmin || (mine && item.status === "draft")) && (
                <Dialog title="Delete this item?" description="Only drafts that nobody has opened can be deleted. Use Archive otherwise." trigger={<Button variant="outline" className="text-red-700">Delete</Button>}>
                  <ActionForm action={deleteLibraryItem} redirectTo="/library">
                    <input type="hidden" name="item_id" value={item.id} />
                    <div className="flex justify-end"><SubmitButton variant="danger">Delete</SubmitButton></div>
                  </ActionForm>
                </Dialog>
              )}
              {!canEdit && !isAdmin && <p className="text-sm text-muted">Published items are changed by an admin.</p>}
            </CardBody>
          </Card>
        )}
      </div>
      {staff && item.source === "file" && (
        <Card className="mt-4">
          <CardHeader title="Version history" />
          {!versions?.length ? <EmptyState title="No versions" /> : (
            <div className="overflow-x-auto"><Table><THead><TR><TH>Version</TH><TH>File</TH><TH>Note</TH><TH>Uploaded</TH></TR></THead>
              <TBody>{versions.map((v) => <TR key={v.version}><TD>v{v.version}{v.version === item.version && <Badge tone="green" className="ml-2">Current</Badge>}</TD><TD><a className="text-brand-700 hover:underline" href={`/api/files?bucket=library-files&path=${encodeURIComponent(v.file_path)}`} target="_blank" rel="noopener">{v.file_name ?? "file"}</a> <span className="text-xs text-muted">{kb(v.file_size)}</span></TD><TD className="text-sm">{v.change_note ?? "—"}</TD><TD className="text-xs">{formatDateTime(v.created_at)}</TD></TR>)}</TBody>
            </Table></div>
          )}
        </Card>
      )}
      {(isAdmin || mine) && (
        <Card className="mt-4">
          <CardHeader title="Recent opens" description="Last 50. Older versions are counted too." />
          {!downloads?.length ? <EmptyState title="Nobody has opened it yet" /> : (
            <div className="overflow-x-auto"><Table><THead><TR><TH>When</TH><TH>Who</TH><TH>Version</TH></TR></THead>
              <TBody>{downloads.map((d, i) => <TR key={i}><TD className="text-xs">{formatDateTime(d.created_at)}</TD><TD>{d.profiles?.full_name ?? "—"} <span className="text-xs text-muted">{d.profiles?.role === "trainer" ? "mentor" : d.profiles?.role}</span></TD><TD>v{d.version}</TD></TR>)}</TBody>
            </Table></div>
          )}
        </Card>
      )}
    </>
  );
}
