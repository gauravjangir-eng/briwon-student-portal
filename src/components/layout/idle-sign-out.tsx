"use client";
import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

const KEY = "briwon-last-activity";
const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"] as const;
const WARN_MS = 60_000;

/**
 * Signs an admin out after `minutes` without any click, key press, scroll or touch, in any of
 * their open tabs (the last activity time is shared through localStorage). One minute before, a
 * banner asks "still there?". Protects an admin panel left open on a shared or office computer.
 */
export function IdleSignOut({ minutes, signOut }: { minutes: number; signOut: () => Promise<void> }) {
  const [warn, setWarn] = useState(false);
  const fired = useRef(false);
  const limit = minutes * 60_000;

  useEffect(() => {
    if (!minutes) return;
    const now = () => Date.now();
    const last = () => Number(localStorage.getItem(KEY)) || now();
    let lastWrite = 0;
    const touch = () => {
      const t = now();
      if (t - lastWrite < 5_000) return; // at most one write every 5 seconds
      lastWrite = t;
      localStorage.setItem(KEY, String(t));
      setWarn(false);
    };
    localStorage.setItem(KEY, String(now()));
    EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      const idle = now() - last();
      if (idle >= limit && !fired.current) {
        fired.current = true;
        void signOut();
      } else setWarn(idle >= limit - WARN_MS);
    }, 5_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, touch));
      window.clearInterval(timer);
    };
  }, [minutes, limit, signOut]);

  if (!warn) return null;
  return (
    <div role="alertdialog" aria-live="assertive" aria-label="You will be signed out"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-lg lg:bottom-6">
      <Clock className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">You have been inactive. For safety you will be signed out in about a minute.</p>
      <Button size="sm" onClick={() => { localStorage.setItem(KEY, String(Date.now())); setWarn(false); }}>I&apos;m still here</Button>
    </div>
  );
}
