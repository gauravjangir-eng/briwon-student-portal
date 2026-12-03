import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pointsFor } from "@/lib/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { PointsHistory, PointsStats } from "@/components/points";

export const metadata = { title: "My points" };

export default async function MyPoints() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const [{ summary, rows }, { data: rules }] = await Promise.all([
    pointsFor(supabase, user.studentId, 500),
    supabase.from("points_rules").select("key, label, points, enabled").eq("enabled", true).order("sort_order"),
  ]);
  return (
    <>
      <PageHeader title="My points" description="Points are added and deducted automatically from your attendance, assignments, projects and assessments. Trainers can also award bonuses." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card><CardBody><PointsStats s={summary} /></CardBody></Card>
          <Card>
            <CardHeader title="How points work" />
            <CardBody>
              <ul className="space-y-1.5 text-sm">
                {(rules ?? []).map((r) => (
                  <li key={r.key} className="flex justify-between gap-3"><span>{r.label}</span><span className={r.key === "behaviour_bonus" || r.points > 0 ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>{r.key === "behaviour_bonus" ? `up to +${r.points}` : r.points > 0 ? `+${r.points}` : r.points}</span></li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">Excused absences never cost points. Corrections are shown as separate rows, so your history always adds up.</p>
            </CardBody>
          </Card>
        </div>
        <Card className="lg:col-span-2">
          <CardHeader title="History" />
          <PointsHistory rows={rows} />
        </Card>
      </div>
    </>
  );
}
