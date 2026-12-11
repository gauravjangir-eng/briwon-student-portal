import { UserSquare } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, InfoNote, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/client";
import { reviewPortfolio } from "@/lib/actions/portfolio";
import { formatDateTime, humanize } from "@/lib/utils";

export const metadata = { title: "Portfolios" };

export default async function PortfoliosReviewPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const status = ["pending_review", "published", "private", "hidden"].includes(sp.status ?? "") ? sp.status! : "pending_review";
  const supabase = await createClient();
  const { data: rows } = await supabase.from("portfolios").select("*, students(full_name, student_code)").eq("status", status).order("updated_at", { ascending: false }).limit(100);
  const ids = (rows ?? []).map((r) => r.student_id);
  const { data: items } = ids.length ? await supabase.from("portfolio_items").select("student_id, title, description, link, is_visible").in("student_id", ids).eq("is_visible", true) : { data: [] };

  return (
    <>
      <PageHeader title="Student portfolios" description="Students publish only with their own consent. Check each page for private details (contact data, documents) before approving." />
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        {["pending_review", "published", "private", "hidden"].map((s) => <a key={s} href={`/admin/portfolios?status=${s}`} className={s === status ? "font-semibold text-brand-700" : "text-muted hover:text-ink"}>{humanize(s)}</a>)}
      </div>
      <div className="mb-4"><InfoNote>E-mail addresses and phone numbers are refused automatically. Approving does not give consent: only the student can, and they can withdraw at any time.</InfoNote></div>
      {!rows?.length ? <Card><EmptyState icon={UserSquare} title="Nothing here" description={status === "pending_review" ? "No portfolio is waiting for a check." : undefined} /></Card> : (
        <div className="space-y-4">
          {rows.map((p) => (
            <Card key={p.student_id}>
              <CardBody>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">{p.display_name} <span className="text-sm font-normal text-muted">({p.students?.full_name} · {p.students?.student_code})</span></p>
                    <p className="text-sm text-muted">/p/{p.slug} · updated {formatDateTime(p.updated_at)}{p.consent_at ? ` · consent ${formatDateTime(p.consent_at)}` : " · no consent"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.status === "pending_review" && <ConfirmAction action={reviewPortfolio} fields={{ student_id: p.student_id, decision: "approve" }} label="Approve" variant="primary" title="Publish this portfolio?" description="It becomes visible to anyone with the link." confirmLabel="Publish" />}
                    {p.status === "pending_review" && <ConfirmAction action={reviewPortfolio} fields={{ student_id: p.student_id, decision: "reject" }} label="Send back" title="Send back to the student?" reasonField={{ name: "note", label: "What needs to change" }} confirmLabel="Send back" />}
                    {p.status !== "hidden" && <ConfirmAction action={reviewPortfolio} fields={{ student_id: p.student_id, decision: "hide" }} label="Hide" title="Hide this portfolio?" description="The public page stops working until you allow it again." reasonField={{ name: "note", label: "Reason (shown to the student)" }} confirmVariant="danger" confirmLabel="Hide" />}
                    {p.status === "hidden" && <ConfirmAction action={reviewPortfolio} fields={{ student_id: p.student_id, decision: "unhide" }} label="Allow again" title="Allow the student to publish again?" description="It stays private until the student asks to publish." confirmLabel="Allow" />}
                  </div>
                </div>
                {p.headline && <p className="mt-3 font-medium">{p.headline}</p>}
                {p.about && <p className="mt-1 whitespace-pre-line text-sm">{p.about}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {p.show_skills && <Badge>Skills shown</Badge>}{p.show_certificates && <Badge>Certificates shown</Badge>}{p.show_projects && <Badge>Projects shown</Badge>}
                </div>
                {p.show_projects && (items ?? []).filter((i) => i.student_id === p.student_id).map((i, n) => (
                  <div key={n} className="mt-2 rounded-lg border border-line p-3 text-sm"><b>{i.title}</b>{i.description && <p className="text-muted">{i.description}</p>}{i.link && <p className="break-all text-brand-700">{i.link}</p>}</div>
                ))}
                {p.review_note && <p className="mt-2 text-xs text-muted">Last note: {p.review_note}</p>}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
