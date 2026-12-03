"use client";
import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { TodayAttendanceCard } from "./today-attendance";
import type { TodayAttendanceData } from "@/lib/today-attendance";

const KEY = "briwon.attendance-popup";

/**
 * Opens today's attendance as a popup the first time the student lands on the dashboard in a
 * browser session (i.e. right after signing in), so attendance is the first thing they see.
 * Only shown when there is a class today. Closing it keeps it closed until the next session.
 */
export function AttendancePopup({ data }: { data: TodayAttendanceData }) {
  const [open, setOpen] = useState(false);
  const hasClass = data.sessions.some((s) => s.window !== "cancelled");
  const day = data.dateLabel;

  useEffect(() => {
    if (!hasClass) return;
    let seen: string | null = null;
    try { seen = sessionStorage.getItem(KEY); } catch { /* storage blocked: still show it */ }
    if (seen !== day) setOpen(true);
  }, [hasClass, day]);

  const change = (v: boolean) => {
    setOpen(v);
    if (!v) { try { sessionStorage.setItem(KEY, day); } catch { /* ignore */ } }
  };

  if (!hasClass) return null;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={change}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-brand-950/50 backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3">
            <div>
              <DialogPrimitive.Title className="text-base font-semibold text-ink">First, your attendance</DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-muted">Mark today&apos;s class before you continue.</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="rounded-lg p-1 text-muted hover:bg-slate-100" aria-label="Close"><X className="size-5" /></DialogPrimitive.Close>
          </div>
          <TodayAttendanceCard {...data} className="mb-0 rounded-none border-0 shadow-none" />
          <div className="flex justify-end border-t border-line px-5 py-3">
            <DialogPrimitive.Close className="rounded-lg px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50">Go to dashboard</DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
