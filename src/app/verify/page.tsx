import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Verify a certificate" };

export default function VerifyIndex() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-card">
        <Link href="/"><BrandLogo /></Link>
        <h1 className="mt-6 text-2xl font-bold">Verify a certificate</h1>
        <p className="mt-1 text-sm text-muted">Scan the QR code on the certificate, or enter its certificate number together with the holder&apos;s full name exactly as printed.</p>
        <VerifyForm />
      </div>
    </main>
  );
}
