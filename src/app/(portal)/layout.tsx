import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { getPanelView, requireRole } from "@/lib/auth";
import { stopPanelView } from "@/lib/actions/panel-view";
import { ArrowLeftRight, Eye, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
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
  const [{ count }, { data: latest }, jar, { count: joinRequests }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(6),
    cookies(),
    // Pending join requests, shown as a badge on "Join Requests" in the admin menu.
    user.role === "admin" && !view
      ? supabase.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  const collapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";

  // While an admin is inside a student's or mentor's panel: a bar pinned to the very top of every page,
  // with "Return to admin panel" always one tap away (phones included).
  const previewBar = view && (
    <div className="flex items-center gap-2 border-b border-amber-300 bg-amber-100 px-3 py-2 text-sm text-amber-950 sm:gap-3 sm:px-6" role="status">
      <Eye className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate" title={`${view.name}${view.code ? ` (${view.code})` : ""}`}>
        <span className="font-semibold"><span className="hidden sm:inline">Viewing {view.kind === "student" ? "student" : "mentor"} panel</span><span className="sm:hidden">Viewing</span>:</span> {view.name}
        <span className="hidden md:inline">{view.code ? ` (${view.code})` : ""}</span>
        <span className="hidden text-amber-800 xl:inline"> · read-only, nothing is done in their name</span>
      </span>
      <form action={stopPanelView} className="shrink-0">
        <input type="hidden" name="to" value="switch" />
        <button aria-label={`Switch ${view.kind === "student" ? "student" : "mentor"}`} title={`Open another ${view.kind === "student" ? "student" : "mentor"}'s panel`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50">
          <ArrowLeftRight className="size-3.5" aria-hidden /> <span className="hidden sm:inline">Switch {view.kind === "student" ? "student" : "mentor"}</span>
        </button>
      </form>
      <form action={stopPanelView} className="shrink-0">
        <button className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-amber-700">
          <Undo2 className="size-3.5" aria-hidden /> Return to admin panel
        </button>
      </form>
    </div>
  );

  const header = (
    <div className="sticky top-0 z-20">
    {previewBar}
    <header className="flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <MobileNav role={navRole} />
      <Link href="/" aria-label="Briwon Academy home" className="lg:hidden md:hidden"><BrandMark className="size-8" /></Link>
      <div className="hidden flex-1 md:block"><GlobalSearch role={navRole} /></div>
      <div className="ml-auto flex items-center gap-2">
        {user.role === "admin" && !view && (
          <Link href="/admin/panels" title="Open any student's or mentor's panel"
            className="hidden items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 hover:border-brand-200 hover:bg-brand-50 sm:inline-flex">
            <Eye className="size-3.5" aria-hidden /> Open student panel
          </Link>
        )}
        <NotificationsMenu unread={count ?? 0} items={latest ?? []} />
        <UserMenu name={user.fullName} email={user.email} role={user.role} signOut={signOut} />
      </div>
    </header>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <PortalShell role={navRole} initialCollapsed={collapsed} header={header} badges={{ joinRequests: joinRequests ?? 0 }}>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-24">
          <div className="mb-4 md:hidden"><GlobalSearch role={navRole} /></div>
          <InstallApp />
          <Breadcrumbs role={navRole} />
          {children}
        </main>
      </PortalShell>
      {/* Phones and tablets: the most used pages one tap away. */}
      <BottomNav role={navRole} badges={{ joinRequests: joinRequests ?? 0 }} />
      {/* Free inbuilt assistant for every role. Admin actions are admin-only on the server. */}
      <BriwonAssistant firstName={user.fullName.split(/\s+/)[0] ?? ""} role={user.role} />
    </div>
  );
}
