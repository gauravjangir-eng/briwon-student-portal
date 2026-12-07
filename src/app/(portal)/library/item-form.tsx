import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveLibraryItem } from "@/lib/actions/library";
import { LIBRARY_CATEGORIES } from "@/lib/erp-validation";
import { humanize } from "@/lib/utils";

type Opt = { id: string; label: string };
export type LibraryItemValues = {
  id: string; title: string; description: string | null; category: string; course_id: string | null; module_id: string | null;
  batch_id: string | null; tags: string[]; source: string; url: string | null; status: string;
};

/** Add or edit a library item. New items get their id up front so a file can be uploaded into its folder. */
export function LibraryItemForm({ id, item, courses, modules, batches, isAdmin }: {
  id: string; item?: LibraryItemValues; courses: Opt[]; modules: Opt[]; batches: Opt[]; isAdmin: boolean;
}) {
  const editing = Boolean(item);
  return (
    <ActionForm action={saveLibraryItem} resetOnSuccess={!editing}>
      <input type="hidden" name="id" value={id} />
      <FormField label="Title" name="title" required><Input id="title" name="title" maxLength={150} defaultValue={item?.title} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Category" name="category" required>
          <Select id="category" name="category" defaultValue={item?.category ?? "notes"}>{LIBRARY_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>
        </FormField>
        <FormField label="Course" name="course_id" hint={isAdmin ? "Leave empty for all students." : "Only courses you teach."}>
          <Select id="course_id" name="course_id" defaultValue={item?.course_id ?? ""}><option value="">{isAdmin ? "All courses" : "General (all courses)"}</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
        </FormField>
        <FormField label="Module (optional)" name="module_id">
          <Select id="module_id" name="module_id" defaultValue={item?.module_id ?? ""}><option value="">—</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
        </FormField>
        <FormField label="Only for batch (optional)" name="batch_id">
          <Select id="batch_id" name="batch_id" defaultValue={item?.batch_id ?? ""}><option value="">Every batch of the course</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</Select>
        </FormField>
      </div>
      <FormField label="Description" name="description"><Textarea id="description" name="description" maxLength={2000} defaultValue={item?.description ?? ""} /></FormField>
      <FormField label="Tags" name="tags" hint="Comma separated, e.g. html, css, basics"><Input id="tags" name="tags" maxLength={400} defaultValue={item?.tags.join(", ")} /></FormField>
      {editing ? <input type="hidden" name="source" value={item!.source} /> : (
        <>
          <FormField label="Type" name="source" required>
            <Select id="source" name="source" defaultValue="file"><option value="file">File upload</option><option value="link">External link (video, website)</option></Select>
          </FormField>
          <FormField label="File" name="file" hint="PDF, Word, PowerPoint, ZIP, text or image, up to 10 MB. Needed for a file upload.">
            <Input id="file" name="file" type="file" className="py-1.5" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg,.webp"
              data-bucket="library-files" data-folder="{id}" data-allowed="pdf,docx,doc,pptx,ppt,zip,txt,png,jpg,webp" />
          </FormField>
          <FormField label="Link" name="url" hint="Needed for an external link."><Input id="url" name="url" type="url" placeholder="https://" /></FormField>
        </>
      )}
      <FormField label="Save as" name="submit">
        <Select id="submit" name="submit" defaultValue={isAdmin ? (item?.status === "published" ? "published" : "draft") : "pending_approval"}>
          <option value="draft">Draft (only you{isAdmin ? " and admins" : ""} see it)</option>
          {isAdmin ? <option value="published">Published (students can open it)</option> : <option value="pending_approval">Send to an admin for approval</option>}
        </Select>
      </FormField>
      <div className="flex justify-end"><SubmitButton>{editing ? "Save changes" : "Save item"}</SubmitButton></div>
    </ActionForm>
  );
}
