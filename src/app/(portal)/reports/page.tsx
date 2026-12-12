import { redirect } from "next/navigation";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { batchOptions } from "@/lib/queries";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { ReportsGrid } from "./reports-grid";

export const metadata = { title: "Reports" };

export default async function MyReportsPage() {
  const user = await requireViewer();
  if (user.role === "admin") redirect("/admin/reports");
  const supabase = await createClient();
  const batches = user.role === "trainer" ? await batchOptions(supabase, user) : [];
  return (
    <>
      <PageHeader title={user.role === "student" ? "Download my records" : "Reports"}
        description={user.role === "student" ? "Your own attendance, assignments and points as Excel, CSV or PDF." : "Exports for the batches you teach. Contact details and fees are never included."} />
      <div className="mb-4"><InfoNote>Every export is recorded in the audit log. Keep downloaded files private.</InfoNote></div>
      {user.preview
        ? <InfoNote tone="amber">Preview: downloads here are made for the signed-in account, so they are switched off. Download this {user.role === "student" ? "student's" : "mentor's"} records from <Link href="/admin/reports" className="font-semibold underline">Admin → Reports</Link>.</InfoNote>
        : <ReportsGrid role={user.role} batches={batches} />}
    </>
  );
}
