import { BadgeCheck, ShieldX } from "lucide-react";
import { formatDate } from "@/lib/utils";

export type PublicCertificate = { certificate_number: string; student_name: string; course_name: string; completion_date: string; grade: string; status: string };

/** The only certificate details shown publicly. */
export function CertificateResult({ cert }: { cert: PublicCertificate }) {
  const valid = cert.status === "approved";
  return (
    <>
      <div className={`flex items-center gap-3 rounded-xl px-4 py-3 ${valid ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
        {valid ? <BadgeCheck className="size-6 shrink-0" /> : <ShieldX className="size-6 shrink-0" />}
        <p className="font-semibold">{valid ? "This certificate is authentic and valid." : "This certificate has been revoked."}</p>
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {[["Awarded to", cert.student_name], ["Course", cert.course_name], ["Certificate no.", cert.certificate_number],
          ["Completion date", formatDate(cert.completion_date)], ["Grade", cert.grade]].map(([k, v]) => (
          <div key={k}><dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt><dd className="mt-1 font-semibold">{v}</dd></div>
        ))}
      </dl>
    </>
  );
}
