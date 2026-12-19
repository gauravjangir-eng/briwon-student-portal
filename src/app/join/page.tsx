import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { JOIN_ROLES } from "@/lib/validation";
import { JoinForm } from "./join-form";

export const metadata = { title: "Join Briwon Academy portal", robots: { index: false, follow: false } };

type Role = (typeof JOIN_ROLES)[number];

async function loadCourses() {
  if (!hasServiceRoleKey()) return [];
  const { data } = await createAdminClient().from("courses").select("id, name").eq("status", "active").order("name");
  return data ?? [];
}

/**
 * The one link the admin shares with students, mentors and staff (/join, or /join?as=mentor).
 * The person asks for access; an admin approves it, picks the role and sets the password.
 */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const sp = await searchParams;
  const role: Role = (JOIN_ROLES as readonly string[]).includes(sp.as ?? "") ? (sp.as as Role) : "student";
  const courses = await loadCourses();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-6 shadow-card sm:p-8">
        <Link href="/"><BrandLogo /></Link>
        <h1 className="mt-6 text-2xl font-bold">Get your portal login</h1>
        <p className="mt-1 text-sm text-muted">Fill this once. The Briwon team approves it and sends your username and password on WhatsApp.</p>
        <JoinForm defaultRole={role} courses={courses} />
        <p className="mt-6 text-center text-sm text-muted">Already have a login? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>
      </div>
    </main>
  );
}
