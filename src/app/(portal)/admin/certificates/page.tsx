import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { CertificateHistory, CertificateOverview, type OverviewParams } from "./overview";

export const metadata = { title: "Certificates" };

export default async function CertificatesPage({ searchParams }: { searchParams: Promise<OverviewParams> }) {
  const user = await requireRole("admin");
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Certificate eligibility" description="Calculated from attendance, assignments, projects, assessments and fees. Nothing is issued automatically: an admin approves each certificate." />
      <CertificateOverview user={user} sp={sp} basePath="/admin/certificates" />
      <CertificateHistory />
    </>
  );
}
