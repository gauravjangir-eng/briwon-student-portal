import { BookOpen, Pencil, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BUILTIN_KB, type KbEntry } from "@/lib/ai/academy-kb";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { ActionForm, ConfirmAction, Dialog, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { deleteKbEntry, saveKbEntry, setKbEntryActive } from "@/lib/actions/knowledge";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Briwon Assistant" };

const AUDIENCE = { all: "Everyone", student: "Students", staff: "Admins & trainers" } as const;

type Saved = { id: string; slug: string; title: string; keywords: string[]; answer: string; audience: string; is_active: boolean; updated_at: string };

export default async function AssistantKnowledgePage() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("assistant_kb_entries").select("id, slug, title, keywords, answer, audience, is_active, updated_at").order("updated_at", { ascending: false });
  const tableMissing = error?.code === "42P01" || error?.code === "PGRST205";
  const saved = (data ?? []) as Saved[];
  const bySlug = new Map(saved.map((s) => [s.slug, s]));
  const needsInfo = BUILTIN_KB.filter((e) => e.needsInfo && !bySlug.get(e.slug)?.is_active);

  return (
    <>
      <PageHeader title="Briwon Assistant" back={{ href: "/admin/settings", label: "Settings" }}
        description="The free inbuilt assistant answers only from this knowledge base: no paid AI, no API key. Add the academy's own details here and the assistant uses them right away."
        actions={!tableMissing && <EntryDialog trigger={<Button><Plus /> New answer</Button>} title="New answer" />} />

      {tableMissing && (
        <div className="mb-6"><InfoNote tone="amber">
          Editing needs one new table. Open Supabase → SQL editor and run the file <code>supabase/migrations/20261203000100_assistant_knowledge.sql</code> once (it only creates the new table; it doesn&apos;t touch existing data). Until then the assistant uses the built-in answers below.
        </InfoNote></div>
      )}
      {error && !tableMissing && <div className="mb-6"><InfoNote tone="amber">Couldn&apos;t load saved answers right now. The built-in answers still work.</InfoNote></div>}

      {!!needsInfo.length && (
        <Card className="mb-6">
          <CardHeader title="Waiting for your information" description="Until you fill these in, the assistant tells people the information is not available yet and gives the academy's phone and email." />
          <CardBody className="space-y-2">
            {needsInfo.map((e) => (
              <div key={e.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div><p className="font-medium">{e.title}</p><p className="text-xs text-muted">Slug: <code>{e.slug}</code></p></div>
                {!tableMissing && <EntryDialog trigger={<Button size="sm" variant="outline"><Pencil /> Add answer</Button>} title={e.title} entry={{ ...e, answer: "" }} lockSlug />}
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader title="Your answers" description="Answers saved here replace the built-in answer with the same slug. Switch one off to stop using it." />
        {saved.length ? (
          <Table>
            <THead><TR><TH>Question</TH><TH>For</TH><TH>Status</TH><TH>Updated</TH><TH className="text-right">Actions</TH></TR></THead>
            <TBody>
              {saved.map((s) => (
                <TR key={s.id}>
                  <TD><p className="font-medium">{s.title}</p><p className="text-xs text-muted"><code>{s.slug}</code>{BUILTIN_KB.some((b) => b.slug === s.slug) && " · replaces a built-in answer"}</p></TD>
                  <TD>{AUDIENCE[s.audience as keyof typeof AUDIENCE] ?? s.audience}</TD>
                  <TD>{s.is_active ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</TD>
                  <TD className="text-xs text-muted">{formatDateTime(s.updated_at)}</TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-2">
                      <EntryDialog trigger={<Button size="sm" variant="outline">Edit</Button>} title="Edit answer" entry={{ ...s, audience: s.audience as KbEntry["audience"] }} lockSlug />
                      <ConfirmAction action={setKbEntryActive} fields={{ id: s.id, active: String(!s.is_active) }} label={s.is_active ? "Switch off" : "Switch on"}
                        title={s.is_active ? "Switch this answer off?" : "Switch this answer on?"} />
                      <ConfirmAction action={deleteKbEntry} fields={{ id: s.id }} label="Remove" variant="ghost"
                        title="Remove this answer?" description={BUILTIN_KB.some((b) => b.slug === s.slug) ? "The built-in answer comes back." : "The assistant will no longer know this answer."} />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState icon={BookOpen} title="No saved answers yet" description="Add the course fees, batch timings or any other academy information you want the assistant to give." />}
      </Card>

      <Card>
        <CardHeader title={`Built-in answers (${BUILTIN_KB.length})`} description="From the academy information you provided. Press Edit to change one: your version is saved above and used instead." />
        <CardBody className="space-y-2">
          {BUILTIN_KB.map((e) => (
            <details key={e.slug} className="rounded-xl border border-line p-3 open:bg-canvas">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{e.title}</span>
                <span className="flex items-center gap-2">
                  {bySlug.get(e.slug)?.is_active && <Badge tone="blue">Replaced by your answer</Badge>}
                  {e.needsInfo && !bySlug.get(e.slug)?.is_active && <Badge tone="amber">Needs your info</Badge>}
                  <Badge>{AUDIENCE[e.audience]}</Badge>
                </span>
              </summary>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-ink">{e.answer}</pre>
              <p className="mt-2 text-xs text-muted">Keywords: {e.keywords.join(", ")}</p>
              {!tableMissing && <div className="mt-3"><EntryDialog trigger={<Button size="sm" variant="outline"><Pencil /> Edit</Button>} title={`Edit: ${e.title}`} entry={bySlug.get(e.slug) ? { ...e, ...bySlug.get(e.slug)!, audience: bySlug.get(e.slug)!.audience as KbEntry["audience"] } : e} lockSlug /></div>}
            </details>
          ))}
        </CardBody>
      </Card>
    </>
  );
}

function EntryDialog({ trigger, title, entry, lockSlug }: { trigger: React.ReactNode; title: string; entry?: Pick<KbEntry, "slug" | "title" | "keywords" | "answer" | "audience">; lockSlug?: boolean }) {
  return (
    <Dialog trigger={trigger} title={title} wide description="Write facts only. People see this answer exactly as written.">
      <ActionForm action={saveKbEntry}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Question" name="title" required><Input id="title" name="title" defaultValue={entry?.title} placeholder="What is the course fee?" /></FormField>
          <FormField label="Slug (short id)" name="slug" required hint="Small letters and dashes, e.g. course-fees">
            {lockSlug ? <><Input id="slug" value={entry?.slug} readOnly className="bg-slate-50 font-mono" /><input type="hidden" name="slug" value={entry?.slug} /></>
              : <Input id="slug" name="slug" defaultValue={entry?.slug} placeholder="course-fees" className="font-mono" />}
          </FormField>
        </div>
        <FormField label="Answer" name="answer" required hint="Use - for bullet points and **bold** for important words. Links to portal pages like [Fees](/student/fees) work.">
          <Textarea id="answer" name="answer" rows={9} defaultValue={entry?.answer} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <FormField label="Keywords" name="keywords" hint="Comma separated words people might type, in English and Hinglish (e.g. fee, fees, kitni fees, price)">
            <Input id="keywords" name="keywords" defaultValue={entry?.keywords.join(", ")} />
          </FormField>
          <FormField label="Shown to" name="audience">
            <Select id="audience" name="audience" defaultValue={entry?.audience ?? "all"}>
              <option value="all">Everyone</option><option value="student">Students</option><option value="staff">Admins &amp; trainers</option>
            </Select>
          </FormField>
        </div>
        <div className="flex justify-end"><SubmitButton>Save answer</SubmitButton></div>
      </ActionForm>
    </Dialog>
  );
}
