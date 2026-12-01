"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, ChevronRight, CornerDownLeft, Home, Search, Users } from "lucide-react";
import { EXTRA_PAGES, NAV, findNavItem } from "./nav";
import { cn, formatDateTime } from "@/lib/utils";
import type { Role } from "@/lib/auth";

/** Search box for pages and (for staff) students. Ctrl/⌘ + K focuses it. */
export function GlobalSearch({ role }: { role: Role }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const searchStudents = role !== "student";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); setOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    const pages = NAV[role].flatMap((s) => s.items.map((i) => ({ href: i.href, label: i.label, group: s.title ?? "General", icon: i.icon })));
    const matches = term ? pages.filter((p) => p.label.toLowerCase().includes(term) || p.group.toLowerCase().includes(term)).slice(0, 6) : pages.slice(0, 6);
    const out: { href: string; label: string; hint: string; icon: typeof Users }[] = [];
    if (searchStudents && term) out.push({ href: `/students?q=${encodeURIComponent(q.trim())}`, label: `Search students for “${q.trim()}”`, hint: "Name, Student ID, email or phone", icon: Users });
    for (const m of matches) out.push({ href: m.href, label: m.label, hint: m.group, icon: m.icon });
    return out;
  }, [q, role, searchStudents]);

  const go = (href: string) => { setOpen(false); setQ(""); input.current?.blur(); router.push(href); };

  return (
    <div className="relative w-full max-w-md" role="search">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        ref={input}
        value={q}
        onChange={(e) => { setQ(e.target.value); setIndex(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && results[index]) { e.preventDefault(); go(results[index].href); }
          else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
        }}
        placeholder={searchStudents ? "Search students or pages…" : "Search pages…"}
        aria-label={searchStudents ? "Search students or pages" : "Search pages"}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="global-search-results"
        aria-activedescendant={open && results[index] ? `gs-${index}` : undefined}
        aria-autocomplete="list"
        className="h-10 w-full rounded-xl border border-line bg-canvas pl-9 pr-14 text-sm placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-100"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted md:block">Ctrl K</kbd>
      {open && results.length > 0 && (
        <ul id="global-search-results" role="listbox" className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-xl">
          {!q.trim() && <li className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted" role="presentation">Jump to</li>}
          {results.map((r, i) => (
            <li key={r.href} id={`gs-${i}`} role="option" aria-selected={i === index}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); go(r.href); }}
                onMouseEnter={() => setIndex(i)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm", i === index ? "bg-brand-50" : "")}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><r.icon className="size-4" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{r.label}</span>
                  <span className="block truncate text-xs text-muted">{r.hint}</span>
                </span>
                {i === index && <CornerDownLeft className="size-3.5 text-muted" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type NotificationPreview = { id: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null };

export function NotificationsMenu({ unread, items }: { unread: number; items: NotificationPreview[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="relative grid size-10 place-items-center rounded-xl border border-line bg-white hover:bg-brand-50" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-5 text-ink" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">{unread > 99 ? "99+" : unread}</span>}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{unread} unread</span>}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto p-1.5">
              {items.map((n) => (
                <DropdownMenu.Item key={n.id} asChild>
                  <Link href={n.link?.startsWith("/") ? n.link : "/notifications"} className="flex gap-3 rounded-lg px-2.5 py-2.5 outline-none data-[highlighted]:bg-brand-50">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-slate-200" : "bg-brand-500")} aria-hidden />
                    <span className="min-w-0">
                      <span className={cn("block truncate text-sm", n.read_at ? "text-ink" : "font-semibold text-ink")}>{n.title}</span>
                      {n.body && <span className="line-clamp-2 block text-xs text-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-slate-400">{formatDateTime(n.created_at)}</span>
                    </span>
                  </Link>
                </DropdownMenu.Item>
              ))}
            </div>
          )}
          <div className="border-t border-line p-1.5">
            <DropdownMenu.Item asChild>
              <Link href="/notifications" className="block rounded-lg px-2.5 py-2 text-center text-sm font-medium text-brand-600 outline-none data-[highlighted]:bg-brand-50">View all notifications</Link>
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Home › Section › Page, built from the menu. Hidden on the dashboard itself. */
export function Breadcrumbs({ role }: { role: Role }) {
  const path = usePathname();
  const home = NAV[role][0]!.items[0]!;
  if (path === home.href) return null;
  const item = findNavItem(role, path);
  const section = item ? NAV[role].find((s) => s.items.includes(item))?.title : undefined;
  const label = item?.label ?? EXTRA_PAGES[path];
  if (!label) return null;
  const isDetail = item && path !== item.href;
  return (
    <nav aria-label="Breadcrumb" className="mb-4 hidden text-xs text-muted sm:block">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li><Link href={home.href} className="flex items-center gap-1 hover:text-brand-600"><Home className="size-3.5" aria-hidden /> Dashboard</Link></li>
        {section && <><ChevronRight className="size-3 text-slate-300" aria-hidden /><li>{section}</li></>}
        <ChevronRight className="size-3 text-slate-300" aria-hidden />
        <li>{isDetail ? <Link href={item.href} className="hover:text-brand-600">{label}</Link> : <span className="font-medium text-ink" aria-current="page">{label}</span>}</li>
        {isDetail && <><ChevronRight className="size-3 text-slate-300" aria-hidden /><li className="font-medium text-ink" aria-current="page">Details</li></>}
      </ol>
    </nav>
  );
}
