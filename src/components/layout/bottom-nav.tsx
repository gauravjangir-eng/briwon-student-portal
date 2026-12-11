"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { BOTTOM_NAV, findBottomItem, type NavBadges } from "./nav";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/auth";

/**
 * Bottom tab bar on phones and tablets (below the `lg` breakpoint, where the side menu is hidden).
 * Rendered outside the sticky header: its backdrop-blur would otherwise become the box that this
 * `fixed` bar is placed in.
 */
export function BottomNav({ role, badges = {} }: { role: Role; badges?: NavBadges }) {
  const path = usePathname();
  // A running online exam gets the whole screen.
  if (/^\/student\/exams\/[^/]+/.test(path)) return null;
  const active = findBottomItem(role, path)?.href;
  // "More" opens the existing full menu (the ☰ button in the header), so there is one menu to keep up to date.
  const openMenu = () => document.querySelector<HTMLButtonElement>('header button[aria-label="Open menu"]')?.click();
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(15_28_46/0.12)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {BOTTOM_NAV[role].map((item) => {
          const isActive = item.href === active;
          const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  isActive ? "text-brand-700" : "text-muted hover:text-ink",
                )}
              >
                {isActive && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-brand-500" aria-hidden />}
                <span className={cn("relative grid h-7 w-12 place-items-center rounded-full transition-colors", isActive && "bg-brand-50")}>
                  <item.icon className="size-5" aria-hidden />
                  {badge > 0 && (
                    <span className="absolute -right-0.5 -top-1 grid min-w-4 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-4 text-brand-950 ring-2 ring-white">
                      {badge > 99 ? "99+" : badge}<span className="sr-only"> pending</span>
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={openMenu} className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted hover:text-ink">
            <span className="grid h-7 w-12 place-items-center rounded-full"><Menu className="size-5" aria-hidden /></span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
