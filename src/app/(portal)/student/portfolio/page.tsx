import Link from "next/link";
import { Eye, Plus, Sparkles } from "lucide-react";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { deletePortfolioItem, savePortfolio, savePortfolioItem, setPortfolioVisibility } from "@/lib/actions/portfolio";

export const metadata = { title: "My portfolio" };

const STATUS: Record<string, [string, "gray" | "amber" | "green" | "red"]> = {
  private: ["Private", "gray"], pending_review: ["Waiting for a check", "amber"], published: ["Public", "green"], hidden: ["Hidden by the academy", "red"],
};

export default async function MyPortfolioPage() {
  const user = await requireStudentPage();
  const ro = user.preview; // admin preview: look, never change
  const supabase = await createClient();
  const [{ data: p }, { data: items }, { data: subs }, { data: student }] = await Promise.all([
    supabase.from("portfolios").select("*").eq("student_id", user.studentId).maybeSingle(),
    supabase.from("portfolio_items").select("*").eq("student_id", user.studentId).order("sort_order").order("created_at"),
    supabase.from("project_submissions").select("id, status, projects(title)").eq("student_id", user.studentId).eq("status", "approved"),
    supabase.from("students").select("full_name, skills").eq("id", user.studentId).single(),
  ]);
  const [label, tone] = STATUS[p?.status ?? "private"];
  const suggested = (student?.full_name ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
  const publicUrl = p ? `${env.siteUrl}/p/${p.slug}` : null;

  const itemForm = (it?: NonNullable<typeof items>[number]) => (
    <ActionForm action={savePortfolioItem} resetOnSuccess={!it}>
      {it && <input type="hidden" name="id" value={it.id} />}
      <FormField label="Title" name="title" required><Input id={`t-${it?.id ?? "new"}`} name="title" maxLength={120} defaultValue={it?.title} /></FormField>
      <FormField label="What you did" name="description"><Textarea id={`d-${it?.id ?? "new"}`} name="description" maxLength={1000} defaultValue={it?.description ?? ""} /></FormField>
      <FormField label="Link (optional)" name="link" hint="GitHub, live site or video. Must start with https://"><Input id={`l-${it?.id ?? "new"}`} name="link" type="url" placeholder="https://" defaultValue={it?.link ?? ""} /></FormField>
      <FormField label="Link to an approved Briwon project (optional)" name="project_submission_id" hint="Shows a “verified by Briwon” mark.">
        <Select id={`s-${it?.id ?? "new"}`} name="project_submission_id" defaultValue={it?.project_submission_id ?? ""}><option value="">—</option>{(subs ?? []).map((s) => <option key={s.id} value={s.id}>{s.projects?.title ?? "Project"}</option>)}</Select>
      </FormField>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_visible" defaultChecked={it?.is_visible ?? true} className="size-4 accent-brand-700" /> Show on my public page</label>
      <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
    </ActionForm>
  );

  return (
    <>
      <PageHeader title="My portfolio" description="A public page you can share with employers. Nothing is public until you agree and the academy checks it."
        actions={p?.status === "published" && publicUrl ? <a href={`/p/${p.slug}`} target="_blank" rel="noopener"><Button variant="outline"><Eye /> View public page</Button></a> : null} />
      {ro && <div className="mb-4"><InfoNote tone="amber">Preview: the forms are locked. Only the student can change their portfolio; review it under Portfolios.</InfoNote></div>}
      <div className="mb-4"><InfoNote>Your public page shows only what you write here, the skills you choose to show, your approved certificates and the projects you add. It never shows your e-mail, phone, address, date of birth, fees, attendance, marks or resume.</InfoNote></div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="About me" />
          <CardBody>
            <ActionForm action={savePortfolio} onSuccessClose={false}>
              <fieldset disabled={ro} className="contents">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name to show" name="display_name" required><Input id="display_name" name="display_name" maxLength={80} defaultValue={p?.display_name ?? student?.full_name ?? ""} /></FormField>
                <FormField label="Web address" name="slug" required hint={`${env.siteUrl.replace(/^https?:\/\//, "")}/p/…`}><Input id="slug" name="slug" maxLength={40} defaultValue={p?.slug ?? suggested} /></FormField>
              </div>
              <FormField label="Headline" name="headline"><Input id="headline" name="headline" maxLength={120} placeholder="e.g. Front-end developer in training" defaultValue={p?.headline ?? ""} /></FormField>
              <FormField label="About" name="about" hint="No e-mail addresses or phone numbers."><Textarea id="about" name="about" maxLength={1500} className="min-h-28" defaultValue={p?.about ?? ""} /></FormField>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="show_skills" defaultChecked={p?.show_skills ?? true} className="size-4 accent-brand-700" /> Show my skills{student?.skills?.length ? ` (${student.skills.join(", ")})` : ""}</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="show_certificates" defaultChecked={p?.show_certificates ?? true} className="size-4 accent-brand-700" /> Show approved certificates</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="show_projects" defaultChecked={p?.show_projects ?? true} className="size-4 accent-brand-700" /> Show projects</label>
              </div>
              {!ro && <div className="flex justify-end"><SubmitButton>{p ? "Save" : "Create portfolio"}</SubmitButton></div>}
              </fieldset>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Visibility" action={<Badge tone={tone}>{label}</Badge>} />
          <CardBody className="space-y-3 text-sm">
            {!p ? <p className="text-muted">Save “About me” first.</p> : p.status === "hidden" ? (
              <p>The academy hid this page{p.review_note ? `: ${p.review_note}` : "."} Contact support to discuss it.</p>
            ) : p.status === "private" && ro ? (
              <p className="text-muted">Private. Only the student can ask to make it public.</p>
            ) : p.status === "private" ? (
              <>
                {p.review_note && <InfoNote tone="amber">Needs changes: {p.review_note}</InfoNote>}
                <ActionForm action={setPortfolioVisibility}>
                  <input type="hidden" name="action" value="request" />
                  <label className="flex items-start gap-2"><input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-brand-700" />
                    <span>I agree that Briwon Academy may show this portfolio publicly at <b>/p/{p.slug}</b>. I can make it private again at any time.</span></label>
                  <div className="mt-3 flex justify-end"><SubmitButton>Make public</SubmitButton></div>
                </ActionForm>
              </>
            ) : (
              <>
                <p>{p.status === "published" ? <>Public at <a className="break-all font-semibold text-brand-700 underline" href={`/p/${p.slug}`} target="_blank" rel="noopener">{publicUrl}</a></> : "The academy is checking your page. It becomes public after that."}</p>
                {p.consent_at && <p className="text-xs text-muted">You agreed on {new Date(p.consent_at).toLocaleDateString("en-IN")}.</p>}
                {!ro && <ConfirmAction action={setPortfolioVisibility} fields={{ action: "withdraw" }} label="Make private" title="Make your portfolio private?" description="The public page stops working immediately. Your content is kept." confirmLabel="Make private" />}
              </>
            )}
            <p className="text-xs text-muted">Changing anything on a public page sends it for a quick check again.</p>
          </CardBody>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Projects and work" action={p && !ro && (
          <Dialog title="Add a project" trigger={<Button size="sm"><Plus /> Add</Button>}>{itemForm()}</Dialog>
        )} />
        {!items?.length ? <EmptyState icon={Sparkles} title="No projects yet" description={p ? "Add the work you are proud of." : "Create your portfolio first."} /> : (
          <ul className="divide-y divide-line">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it.title} {!it.is_visible && <Badge>Not shown</Badge>} {it.project_submission_id && <Badge tone="green">Briwon project</Badge>}</p>
                  {it.description && <p className="mt-1 text-sm text-muted">{it.description}</p>}
                  {it.link && <Link href={it.link} target="_blank" rel="noopener" className="text-sm text-brand-700 hover:underline">{it.link}</Link>}
                </div>
                {!ro && <div className="flex gap-2">
                  <Dialog title="Edit project" trigger={<Button size="sm" variant="outline">Edit</Button>}>{itemForm(it)}</Dialog>
                  <ConfirmAction action={deletePortfolioItem} fields={{ id: it.id }} label="Remove" title="Remove this project?" confirmVariant="danger" confirmLabel="Remove" />
                </div>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
