"use client";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { BrandMark } from "@/components/layout/brand";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const DISMISS_KEY = "briwon-install-dismissed";

/**
 * Phones only: a small card offering to add the portal to the home screen.
 * Android/Chrome shows a one-tap Install button; iPhone (Safari has no install button) gets the
 * two steps. Hidden once installed, on computers, or for 30 days after "Not now".
 */
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const dismissed = Number(localStorage.getItem(DISMISS_KEY) ?? 0) > Date.now() - 30 * 86400000;
    const phone = window.matchMedia("(max-width: 1023px)").matches;
    if (standalone || dismissed || !phone) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (isIos) { setIos(true); setHidden(false); }
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); setHidden(false); };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (hidden || (!prompt && !ios)) return null;
  const dismiss = () => { localStorage.setItem(DISMISS_KEY, String(Date.now())); setHidden(true); };

  return (
    // Floats just above the bottom menu instead of sitting at the top of the page: it appears a moment after
    // the page loads, and pushing the whole page down then made content jump (a layout shift).
    <div role="region" aria-label="Install the portal app" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-ink shadow-lg lg:hidden">
      <BrandMark className="size-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install the Briwon app</p>
        {prompt ? (
          <p className="text-muted">Open the portal from your home screen in one tap.</p>
        ) : (
          <p className="text-muted">Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share, then <b>Add to Home Screen</b>.</p>
        )}
        {prompt && (
          <button type="button" className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white hover:bg-brand-800"
            onClick={async () => { await prompt.prompt(); const { outcome } = await prompt.userChoice; if (outcome === "accepted") setHidden(true); setPrompt(null); }}>
            <Download className="size-4" aria-hidden /> Install app
          </button>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="Not now" className="rounded-lg p-1 text-muted hover:bg-white"><X className="size-4" /></button>
    </div>
  );
}
