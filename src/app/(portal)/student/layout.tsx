import { cookies } from "next/headers";
import { requireStudentPage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentEnrollment, settings } from "@/lib/queries";
import { loadTodayAttendance } from "@/lib/today-attendance";
import { PUNCH_PROMPT_COOKIE, PUNCH_SKIP_COOKIE, shouldAutoPrompt } from "@/lib/punch";
import { PunchPopup, type PunchPopupData } from "./punch-popup";

// Role check for the whole section. It runs before the page streams, so a wrong-role
// visitor gets a proper server redirect instead of a page that redirects in the browser.
// Each page still checks its own access as well.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireStudentPage();
  // The attendance punch popup comes first, over whatever page the student lands on:
  //  - right after signing in, always (it shows today's status even when there is nothing to punch), and
  //  - whenever they open the portal while a class is open for check-in that they have not punched in to,
  //    even if they stayed signed in from an earlier day (unless they already closed it for that class).
  // Never for an admin previewing the student panel (they are not the student), never for mentors.
  if (user.preview || user.role !== "student") return <>{children}</>;
  const jar = await cookies();
  const data = await loadPunchPopup(user.studentId);
  const show = jar.get(PUNCH_PROMPT_COOKIE)?.value === "1" || shouldAutoPrompt(data.sessions, jar.get(PUNCH_SKIP_COOKIE)?.value);
  return <>{children}{show && <PunchPopup data={data} />}</>;
}

async function loadPunchPopup(studentId: string): Promise<PunchPopupData> {
  const supabase = await createClient();
  const [{ data: me }, en, st] = await Promise.all([
    supabase.from("students").select("full_name, student_code").eq("id", studentId).maybeSingle(),
    currentEnrollment(supabase, studentId),
    settings(supabase),
  ]);
  const today = en ? await loadTodayAttendance(supabase, studentId, en.batch_id) : null;
  return {
    name: me?.full_name ?? "Student",
    studentCode: me?.student_code ?? null,
    serverNow: new Date().toISOString(),
    sessions: today?.sessions ?? [],
    needsLocation: today?.needsLocation ?? st.checkin_network_mode !== "wifi",
    wifiRequired: today?.wifiRequired ?? (st.checkin_network_mode ?? "off") !== "off",
    enrolled: Boolean(en),
    presentUntil: st.present_until_min,
    lateUntil: st.late_until_min,
  };
}
