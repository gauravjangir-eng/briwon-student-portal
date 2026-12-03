import { requireTrainerPage } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { CertificateOverview, type OverviewParams } from "../../admin/certificates/overview";

export const metadata = { title: "Certificate progress" };

export default async function TrainerCertificatesPage({ searchParams }: { searchParams: Promise<OverviewParams> }) {
  const user = await requireTrainerPage();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Certificate progress" description="Where each of your students stands against the certificate requirements. Certificates are approved by the academy admin." />
      <CertificateOverview user={user} sp={sp} basePath="/trainer/certificates" />
    </>
  );
}
