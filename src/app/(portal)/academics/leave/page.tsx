import { previewScope, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { CorrectionRequests, LeaveRequests } from "@/components/requests";

export const metadata = { title: "Leave & corrections" };

export default async function LeavePage() {
  const user = await requireViewer("admin", "trainer");
  const supabase = await createClient();
  const studentIds = (await previewScope(user))?.studentIds; // admin preview of a mentor: their students only
  return (
    <>
      <PageHeader title="Leave & attendance corrections" description="Requests from students in your batches." />
      <div className="space-y-6"><LeaveRequests supabase={supabase} studentIds={studentIds} /><CorrectionRequests supabase={supabase} canReview={user.role === "admin"} studentIds={studentIds} /></div>
    </>
  );
}
