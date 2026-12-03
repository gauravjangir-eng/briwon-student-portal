import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { batchOptions } from "@/lib/queries";
import { Card } from "@/components/ui/card";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { BulkStudentsForm } from "../bulk-form";

export const metadata = { title: "Bulk add students" };

export default async function BulkStudentsPage() {
  const user = await requireRole("admin");
  const batches = await batchOptions(await createClient(), user);
  return (
    <>
      <PageHeader title="Bulk add students" description="Add a whole class at once. Every student gets a Student ID, joins the batch, and gets a username and password right away. Nothing to do in Supabase."
        actions={<Button asChild variant="outline"><Link href="/admin/users/students"><ArrowLeft /> Students</Link></Button>} />
      {!hasServiceRoleKey() && <div className="mb-4"><InfoNote tone="amber">Creating logins needs <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server.</InfoNote></div>}
      <Card className="p-4 sm:p-6"><BulkStudentsForm batches={batches} /></Card>
      <div className="mt-4 rounded-xl border border-line bg-white p-4 text-sm text-muted">
        <p className="mb-2 font-semibold text-ink">How it works</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>In Excel or Google Sheets, keep three columns: <b>Name</b>, <b>Email</b>, <b>Phone</b>. Select the rows, copy, and paste them above (or save as CSV and pick the file).</li>
          <li>Choose the batch and press <b>Add students</b>. Up to 50 per go; students already in the portal are skipped, never duplicated.</li>
          <li>Send each login on WhatsApp with one click, or download the list. Students set their own password the first time they sign in.</li>
        </ol>
      </div>
    </>
  );
}
