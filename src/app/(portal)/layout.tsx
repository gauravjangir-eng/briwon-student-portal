import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { MobileNav, PortalShell } from "@/components/layout/sidebar";
import { SIDEBAR_COOKIE } from "@/components/layout/nav";
import { Breadcrumbs, GlobalSearch, NotificationsMenu } from "@/components/layout/topbar";
import { UserMenu } from "@/components/layout/user-menu";
import { BriwonAssistant } from "@/components/assistant/assistant-lazy";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole();
  // The academy generated this password: the person chooses their own before using the portal.
  if (user.mustChangePassword) redirect("/set-password");
  const supabase = await createClient();
  const [{ count }, { data: latest }, jar, pointsRequests] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(6),
    cookies(),
    // Badge on "Points Overview" so pending deduction requests are not missed
    user.role === "admin"
      ? supabase.from("points_requests").select("id", { count: "exact", head: true }).eq("status", "pending").then((r) => r.count ?? 0)
      : Promise.resolve(0),
  ]);
  const collapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";

  const header = (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <MobileNav role={user.role} />
      <Link href="/" aria-label="Briwon Academy home" className="lg:hidden md:hidden"><BrandMark className="size-8" /></Link>
      <div className="hidden flex-1 md:block"><GlobalSearch role={user.role} /></div>
      <div className="ml-auto flex items-center gap-2">
        <NotificationsMenu unread={count ?? 0} items={latest ?? []} />
        <UserMenu name={user.fullName} email={user.email} role={user.role} signOut={signOut} />
      </div>
    </header>
  );

  return (
    <div className="min-h-dvh">
      <PortalShell role={user.role} initialCollapsed={collapsed} header={header} badges={{ pointsRequests }}>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-24">
          <div className="mb-4 md:hidden"><GlobalSearch role={user.role} /></div>
          <Breadcrumbs role={user.role} />
          {children}
        </main>
      </PortalShell>
      {/* Free inbuilt assistant for every role. Admin actions are admin-only on the server. */}
      <BriwonAssistant firstName={user.fullName.split(/\s+/)[0] ?? ""} role={user.role} />
    </div>
  );
}
