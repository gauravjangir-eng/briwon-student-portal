import { GraduationCap, UserSquare2 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { PanelForm } from "./panel-form";

export const metadata = { title: "Student & Mentor view" };

/** Admins open the student or mentor panel exactly as that person sees it (read-only). */
export default async function PanelsPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const [{ data: students }, { data: trainers }] = await Promise.all([
    supabase.from("students").select("id, full_name, student_code, enrollments(batches(code))").is("archived_at", null).order("full_name").limit(2000),
    supabase.from("trainers").select("id, full_name, trainer_code").order("full_name").limit(500),
  ]);
  const studentList = (students ?? []).map((s) => {
    const en = Array.isArray(s.enrollments) ? s.enrollments[0] : s.enrollments;
    return { id: s.id, name: s.full_name, code: s.student_code, group: en?.batches?.code ?? "" };
  });
  const mentorList = (trainers ?? []).map((t) => ({ id: t.id, name: t.full_name, code: t.trainer_code, group: "" }));
  return (
    <>
      <PageHeader title="Student & Mentor view" description="See the portal exactly as a student or mentor sees it, to help them or check their work. It is read-only: nothing you press there is done in their name. Press Return to admin panel in the yellow bar at the top to come back." />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><GraduationCap className="size-4 text-brand-600" /> Student panel</span>} description="Dashboard, attendance, assignments, fees, points and certificate of one student." />
          <CardBody><PanelForm kind="student" people={studentList} /></CardBody>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><UserSquare2 className="size-4 text-brand-600" /> Mentor panel</span>} description="Dashboard, reviews and certificate progress of one mentor. Shared pages (sessions, assignments) show every batch to admins." />
          <CardBody><PanelForm kind="trainer" people={mentorList} /></CardBody>
        </Card>
      </div>
    </>
  );
}
