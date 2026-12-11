import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment, pointsFor } from "@/lib/queries";
import { Award, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Progress } from "@/components/ui/misc";
import { setLeaderboardOptIn } from "@/lib/actions/gamification";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { PointsHistory, PointsStats } from "@/components/points";

export const metadata = { title: "My points" };

export default async function MyPoints() {
  const user = await requireStudentPage();
  const supabase = await createClient();
  const [{ summary, rows }, { data: rules }, { data: badges }, enrollment, { data: pref }] = await Promise.all([
    pointsFor(supabase, user.studentId, 500),
    supabase.from("points_rules").select("key, label, points, enabled").eq("enabled", true).order("sort_order"),
    supabase.rpc("my_badge_progress"),
    currentEnrollment(supabase, user.studentId),
    supabase.from("gamification_prefs").select("show_on_leaderboard").eq("student_id", user.studentId).maybeSingle(),
  ]);
  const { data: board } = enrollment?.batch_id ? await supabase.rpc("batch_leaderboard", { p_batch: enrollment.batch_id, p_days: 30 }) : { data: null };
  const optedIn = Boolean(pref?.show_on_leaderboard);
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
        <div className="space-y-6 lg:col-span-2">
        {!!badges?.length && (
          <Card>
            <CardHeader title="Badges" description="Earned automatically from your verified records. Staff cannot hand them out and you cannot claim them." />
            <CardBody className="grid gap-3 sm:grid-cols-2">
              {badges.map((b) => (
                <div key={b.badge_key} className={`rounded-xl border p-3 ${b.awarded_at && !b.revoked ? "border-emerald-200 bg-emerald-50" : "border-line"}`}>
                  <p className="flex items-center gap-2 font-semibold"><Award className={`size-4 ${b.awarded_at && !b.revoked ? "text-emerald-600" : "text-slate-400"}`} />{b.name}{b.awarded_at && !b.revoked && <Badge tone="green">Earned</Badge>}</p>
                  <p className="mt-0.5 text-xs text-muted">{b.description}</p>
                  {!b.awarded_at && <><Progress value={(b.progress / b.threshold) * 100} className="mt-2" /><p className="mt-1 text-xs text-muted">{b.progress} / {b.threshold}</p></>}
                </div>
              ))}
            </CardBody>
          </Card>
        )}
        {enrollment?.batch_id && !user.preview && (
          <Card>
            <CardHeader title={`Leaderboard · ${enrollment.batches?.code ?? "your batch"}`} description="Points in the last 30 days. Only students who choose to join are shown, by first name and initial." />
            <CardBody>
              {!board?.length ? <p className="text-sm text-muted">Nobody has joined the leaderboard yet.</p> : (
                <ol className="divide-y divide-line text-sm">
                  {board.map((r, i) => <li key={i} className={`flex items-center justify-between py-2 ${r.is_me ? "font-semibold text-brand-700" : ""}`}><span className="flex items-center gap-2">{r.rank <= 3 ? <Trophy className="size-4 text-amber-500" /> : <span className="w-4 text-center text-xs text-muted">{r.rank}</span>}{r.display_name}{r.is_me && " (you)"}</span><span>{r.points}</span></li>)}
                </ol>
              )}
              <ActionForm action={setLeaderboardOptIn} className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                {!optedIn && <input type="hidden" name="show" value="on" />}
                <p className="text-sm text-muted">{optedIn ? "You are shown on this leaderboard." : "You are not shown on the leaderboard."}</p>
                <SubmitButton size="sm" variant="outline">{optedIn ? "Hide me" : "Show me on the leaderboard"}</SubmitButton>
              </ActionForm>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="History" />
          <PointsHistory rows={rows} />
        </Card>
        </div>
      </div>
    </>
  );
}
