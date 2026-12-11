"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronsLeft, ChevronsRight, Menu, X } from "lucide-react";
import { NAV, SIDEBAR_COOKIE, findNavItem, type NavBadges } from "./nav";
import { BrandLogo, BrandMark } from "./brand";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/auth";


const GROUPS_KEY = "briwon_nav_groups";

const ShellContext = createContext<{ collapsed: boolean; toggle: () => void; badges: NavBadges }>({ collapsed: false, toggle: () => {}, badges: {} });

/**
 * Holds the desktop sidebar's collapsed state. The state is kept in a cookie so the server
 * renders the right width on the next page load (no jump).
 */
export function PortalShell({ role, initialCollapsed, header, badges = {}, children }: { role: Role; initialCollapsed: boolean; header: React.ReactNode; badges?: NavBadges; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => setCollapsed((c) => {
    const next = !c;
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
    return next;
  });
  return (
    <ShellContext.Provider value={{ collapsed, toggle, badges }}>
      <Sidebar role={role} />
      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
        {header}
        {children}
      </div>
    </ShellContext.Provider>
  );
}

function useGroupState() {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { setClosed(JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "{}")); } catch {}
  }, []);
  const toggle = (title: string) => setClosed((c) => {
    const next = { ...c, [title]: !c[title] };
    try { localStorage.setItem(GROUPS_KEY, JSON.stringify(next)); } catch {}
    return next;
  });
  return { closed, toggle };
}

function NavLinks({ role, collapsed = false, onNavigate }: { role: Role; collapsed?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const active = findNavItem(role, path)?.href;
  const { closed, toggle } = useGroupState();
  const { badges } = useContext(ShellContext);
  const router = useRouter();
  // Load the whole page while the pointer rests on a menu entry, so the click opens it at once
  // (kept for 30 s, see staleTimes in next.config) instead of waiting for the server round trip.
  // Only when the pointer actually rests (150 ms): sweeping the mouse down the menu used to start a
  // full server render for every entry it crossed, and those renders slowed down the page you clicked.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warmNow = (href: string) => { if (href !== path) router.prefetch(href, { kind: PrefetchKind.FULL }); };
  const warm = (href: string) => { cancelWarm(); timer.current = setTimeout(() => warmNow(href), 150); };
  const cancelWarm = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return (
    <nav className={cn(collapsed ? "space-y-3" : "space-y-4")} aria-label="Main">
      {NAV[role].map((section, i) => {
        const hasActive = section.items.some((it) => it.href === active);
        const isOpen = collapsed || !section.title || hasActive || !closed[section.title];
        const listId = `nav-group-${i}`;
        return (
          <div key={i}>
            {section.title && !collapsed && (
              <button
                type="button"
                onClick={() => toggle(section.title!)}
                aria-expanded={isOpen}
                aria-controls={listId}
                disabled={hasActive}
                className={cn(
                  "mb-1 flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] hover:text-white disabled:cursor-default",
                  section.highlight ? "text-amber-300 disabled:hover:text-amber-300" : "text-brand-300/90 disabled:hover:text-brand-300/90",
                )}
              >
                <span className="flex items-center gap-1.5">{section.highlight && <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />}{section.title}</span>
                {!hasActive && <ChevronDown className={cn("size-3.5 transition-transform", !isOpen && "-rotate-90")} aria-hidden />}
              </button>
            )}
            {section.title && collapsed && i > 0 && <div className="mx-3 mb-3 h-px bg-white/10" aria-hidden />}
            {isOpen && (
              <ul id={listId} className={cn("space-y-0.5", section.highlight && !collapsed && "rounded-xl bg-amber-400/[0.07] p-1 ring-1 ring-amber-300/20")}>
                {section.items.map((item) => {
                  const isActive = item.href === active;
                  const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                  return (
                    <li key={item.href} className="relative">
                      <Link
                        href={item.href}
                        // No automatic prefetch of every menu entry on each page load (40+ server
                        // requests at once); pages are loaded on hover, touch or focus instead.
                        prefetch={false}
                        onMouseEnter={() => warm(item.href)}
                        onMouseLeave={cancelWarm}
                        onTouchStart={() => warmNow(item.href)}
                        onFocus={() => warmNow(item.href)}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={collapsed ? (badge ? `${item.label} (${badge} pending)` : item.label) : undefined}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-lg py-2 text-[13.5px] font-medium transition-colors",
                          collapsed ? "justify-center px-0" : "px-3",
                          isActive ? "bg-white/[0.12] text-white" : "text-brand-100/85 hover:bg-white/[0.06] hover:text-white",
                        )}
                      >
                        {isActive && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brand-400" aria-hidden />}
                        <item.icon className={cn("size-[18px] shrink-0", section.highlight ? "text-amber-300" : isActive ? "text-brand-300" : "text-brand-300/70 group-hover:text-brand-200")} aria-hidden />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {badge > 0 && (
                          collapsed
                            ? <span className="absolute right-2 top-1.5 size-2 rounded-full bg-amber-400" aria-hidden />
                            : <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-px text-[11px] font-bold tabular-nums text-brand-950">{badge > 99 ? "99+" : badge}<span className="sr-only"> pending</span></span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar({ role }: { role: Role }) {
  const { collapsed, toggle } = useContext(ShellContext);
  return (
    <aside className={cn("fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-brand-950 bg-brand-900 transition-[width] duration-200 lg:flex", collapsed ? "w-[76px]" : "w-64")}>
      <div className={cn("flex h-16 shrink-0 items-center border-b border-white/[0.08]", collapsed ? "justify-center" : "px-5")}>
        <Link href="/" aria-label="Briwon Academy home">{collapsed ? <BrandMark /> : <BrandLogo light />}</Link>
      </div>
      <div className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-2.5" : "px-3")}><NavLinks role={role} collapsed={collapsed} /></div>
      <div className="border-t border-white/[0.08] p-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn("flex w-full items-center gap-2 rounded-lg py-2 text-sm text-brand-200 hover:bg-white/[0.06] hover:text-white", collapsed ? "justify-center" : "px-3")}
        >
          {collapsed ? <ChevronsRight className="size-[18px]" /> : <><ChevronsLeft className="size-[18px]" /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}

export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button className="grid size-10 place-items-center rounded-lg border border-line bg-white text-ink hover:bg-brand-50 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      {/* Rendered on <body>: the sticky header uses backdrop-blur, which turns it into the box that
          "fixed" children are placed in, so inside it the menu was squeezed into the 64px header. */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-brand-950/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-brand-900 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-5">
              <BrandLogo light />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-white hover:bg-white/10"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4"><NavLinks role={role} onNavigate={() => setOpen(false)} /></div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
