import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { ReportsGrid } from "./reports-grid";

export const metadata = { title: "Reports" };

export default async function MyReportsPage() {
  const user = await requireRole();
  if (user.role === "admin") redirect("/admin/reports");
  const supabase = await createClient();
  const batches = user.role === "trainer" ? await batchOptions(supabase, user) : [];
  return (
    <>
      <PageHeader title={user.role === "student" ? "Download my records" : "Reports"}
        description={user.role === "student" ? "Your own attendance, assignments and points as Excel, CSV or PDF." : "Exports for the batches you teach. Contact details and fees are never included."} />
      <div className="mb-4"><InfoNote>Every export is recorded in the audit log. Keep downloaded files private.</InfoNote></div>
      <ReportsGrid role={user.role} batches={batches} />
    </>
  );
}
