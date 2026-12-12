import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ExternalLink, FileText, Library, Plus } from "lucide-react";
import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageParams, searchTerm } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader, Pagination } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/client";
import { FilterBar } from "@/components/ui/filter-bar";
import { LIBRARY_CATEGORIES } from "@/lib/erp-validation";
import { formatDate, humanize } from "@/lib/utils";
import { LibraryItemForm } from "./item-form";
import { libraryOptions } from "./options";

export const metadata = { title: "Library" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireViewer();
  const sp = await searchParams;
  const supabase = await createClient();
  const staff = user.role !== "student";
  const isAdmin = user.role === "admin";
  const { from, to, page, pageSize } = pageParams(sp, 24);

  let q = supabase.from("library_items").select("id, title, description, category, source, status, tags, version, download_count, updated_at, course_id, courses(code), modules(title), batches(code), uploaded_by_name", { count: "exact" });
  const scope = await previewScope(user);
  if (scope) { // admin preview: what this student or mentor may open (same rule as can_see_library_item)
    const courses = scope.courseIds.join(","), batchIds = scope.batchIds.join(",");
    if (user.role === "student") q = q.eq("status", "published").or(`course_id.is.null,course_id.in.(${courses})`).or(`batch_id.is.null,batch_id.in.(${batchIds})`);
    else q = q.or(`uploaded_by.eq.${user.id},and(status.eq.published,or(course_id.is.null,course_id.in.(${courses})))`);
  }
  const term = searchTerm(sp.q);
  if (term) q = q.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  if (sp.category && (LIBRARY_CATEGORIES as readonly string[]).includes(sp.category)) q = q.eq("category", sp.category);
  if (sp.course) q = sp.course === "general" ? q.is("course_id", null) : q.eq("course_id", sp.course);
  if (sp.tag) q = q.contains("tags", [sp.tag.toLowerCase()]);
  if (staff && sp.status) q = q.eq("status", sp.status);
  else if (staff && !sp.status) q = q.neq("status", "archived");
  const [{ data: items, count }, opts, { count: pending }] = await Promise.all([
    q.order("updated_at", { ascending: false }).range(from, to),
    staff ? libraryOptions(supabase, user) : (scope ? supabase.from("courses").select("id, code, name").in("id", scope.courseIds) : supabase.from("courses").select("id, code, name")).then(({ data }) => ({ courses: (data ?? []).map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` })), modules: [], batches: [] })),
    isAdmin ? supabase.from("library_items").select("id", { count: "exact", head: true }).eq("status", "pending_approval") : Promise.resolve({ count: 0 }),
  ]);

  return (
    <>
      <PageHeader title="Library" description={staff ? "Notes, e-books, slides, templates and links for your courses. Files are private: only people allowed to see an item can open it, and every open is logged." : "Notes, e-books, slides, templates and links for your course."}
        actions={staff && !user.preview && (
          <Dialog wide title="Add to library" description={isAdmin ? "Publish now, or save a draft." : "An admin approves items before students can see them."} trigger={<Button><Plus /> Add item</Button>}>
            <LibraryItemForm id={randomUUID()} isAdmin={isAdmin} {...opts} />
          </Dialog>
        )} />
      {isAdmin && !!pending && <div className="mb-4"><InfoNote tone="amber"><Link href="/library?status=pending_approval" className="font-semibold underline">{pending} item{pending === 1 ? "" : "s"} waiting for your approval</Link></InfoNote></div>}
      <Card>
        <FilterBar q={sp.q} values={sp} placeholder="Search title or description" filters={[
          { name: "category", label: "Category", options: LIBRARY_CATEGORIES.map((c) => ({ value: c, label: humanize(c) })) },
          { name: "course", label: "Course", options: [{ value: "general", label: "General" }, ...opts.courses.map((c) => ({ value: c.id, label: c.label }))] },
          ...(staff ? [{ name: "status", label: "Status", options: ["draft", "pending_approval", "published", "archived"].map((s) => ({ value: s, label: humanize(s) })) }] : []),
        ]} />
        {!items?.length ? <EmptyState icon={Library} title={term || sp.category || sp.course || sp.tag ? "Nothing matches" : "The library is empty"} description={staff ? "Add notes or links for your course." : "Your mentors will add notes and resources here."} /> : (
          <ul className="divide-y divide-line">
            {items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                <div className="mt-0.5 rounded-lg bg-brand-50 p-2 text-brand-700">{i.source === "link" ? <ExternalLink className="size-4" /> : <FileText className="size-4" />}</div>
                <div className="min-w-0 flex-1">
                  <Link href={`/library/${i.id}`} className="font-semibold text-ink hover:text-brand-700 hover:underline">{i.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <Badge>{humanize(i.category)}</Badge>
                    <span>{i.courses?.code ?? "All courses"}{i.modules?.title ? ` · ${i.modules.title}` : ""}{i.batches?.code ? ` · ${i.batches.code} only` : ""}</span>
                    {staff && <StatusBadge status={i.status} />}
                    {i.version > 1 && <span>v{i.version}</span>}
                    {i.tags.map((t) => <Link key={t} href={`/library?tag=${encodeURIComponent(t)}`} className="rounded bg-slate-100 px-1.5 py-0.5 hover:bg-slate-200">#{t}</Link>)}
                  </div>
                  {i.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{i.description}</p>}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted">
                  {staff && <span>{i.download_count} open{i.download_count === 1 ? "" : "s"}</span>}
                  <span className="hidden sm:inline">{formatDate(i.updated_at)}</span>
                  {i.status === "published" && <a href={`/api/library/${i.id}`} target="_blank" rel="noopener" className="rounded-lg border border-line px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50">Open</a>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pageSize={pageSize} total={count ?? 0} searchParams={sp} basePath="/library" />
      </Card>
    </>
  );
}
