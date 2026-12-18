import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { getPanelView, requireRole } from "@/lib/auth";
import { stopPanelView } from "@/lib/actions/panel-view";
import { Eye } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { idleSignOut, signOut } from "@/lib/actions/auth";
import { IdleSignOut } from "@/components/layout/idle-sign-out";
import { MobileNav, PortalShell } from "@/components/layout/sidebar";
import { SIDEBAR_COOKIE } from "@/components/layout/nav";
import { Breadcrumbs, GlobalSearch, NotificationsMenu } from "@/components/layout/topbar";
import { UserMenu } from "@/components/layout/user-menu";
import { BottomNav } from "@/components/layout/bottom-nav";
import { InstallApp } from "@/components/layout/install-app";
import { BriwonAssistant } from "@/components/assistant/assistant-lazy";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole();
  // The academy generated this password: the person chooses their own before using the portal.
  if (user.mustChangePassword) redirect("/set-password");
  const supabase = await createClient();
  // Admin previewing the student or mentor panel: that panel's menu, with a banner to go back.
  const view = await getPanelView();
  const navRole = view?.kind ?? user.role;
  const [{ count }, { data: latest }, jar, { count: joinRequests }, idle] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(6),
    cookies(),
    // Pending join requests, shown as a badge on "Join Requests" in the admin menu.
    user.role === "admin" && !view
      ? supabase.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    // Admins are signed out after this many minutes without activity (0 = never). Security page setting.
    user.role === "admin"
      ? supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle().then(({ data }) => (data as { admin_idle_minutes?: number } | null)?.admin_idle_minutes ?? 30, () => 30)
      : Promise.resolve(0),
  ]);
  const collapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";

  const header = (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <MobileNav role={navRole} />
      <Link href="/" aria-label="Briwon Academy home" className="lg:hidden md:hidden"><BrandMark className="size-8" /></Link>
      <div className="hidden flex-1 md:block"><GlobalSearch role={navRole} /></div>
      <div className="ml-auto flex items-center gap-2">
        <NotificationsMenu unread={count ?? 0} items={latest ?? []} />
        <UserMenu name={user.fullName} email={user.email} role={user.role} signOut={signOut} />
      </div>
    </header>
  );

  return (
    <div className="min-h-dvh">
      <PortalShell role={navRole} initialCollapsed={collapsed} header={header} badges={{ joinRequests: joinRequests ?? 0 }}>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-24">
          <div className="mb-4 md:hidden"><GlobalSearch role={navRole} /></div>
          <InstallApp />
          {view && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <Eye className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <b>{view.kind === "student" ? "Student" : "Mentor"} panel preview:</b> {view.name}{view.code ? ` (${view.code})` : ""}. Read-only: you see their pages, but nothing you press here is done in their name.
              </span>
              <form action={stopPanelView}><button className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">Back to admin</button></form>
            </div>
          )}
          <Breadcrumbs role={navRole} />
          {children}
        </main>
      </PortalShell>
      {/* Phones and tablets: the most used pages one tap away. */}
      <BottomNav role={navRole} badges={{ joinRequests: joinRequests ?? 0 }} />
      {/* Free inbuilt assistant for every role. Admin actions are admin-only on the server. */}
      {idle > 0 && <IdleSignOut minutes={idle} signOut={idleSignOut} />}
      <BriwonAssistant firstName={user.fullName.split(/\s+/)[0] ?? ""} role={user.role} />
    </div>
  );
}
