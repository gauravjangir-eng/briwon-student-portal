"use client";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Friendly page shown when something breaks or a page is missing, instead of a blank or technical
 * error. `reset` re-renders the page; the reference code (Next.js error digest) matches the server
 * log entry, so support can find the cause. No error details reach the browser.
 */
export function ErrorScreen({ title, message, reset, digest, homeHref = "/" }: {
  title: string; message: string; reset?: () => void; digest?: string; homeHref?: string;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <div className="rounded-full bg-amber-50 p-4 text-amber-600"><AlertTriangle className="size-8" aria-hidden /></div>
      <h1 className="mt-4 text-2xl font-bold text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {reset && (
          <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">
            <RotateCcw className="size-4" aria-hidden /> Try again
          </button>
        )}
        <Link href={homeHref} className="inline-flex h-10 items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-brand-50">Go to home</Link>
      </div>
      {digest && <p className="mt-6 text-xs text-muted">If this keeps happening, tell the academy this code: <span className="font-mono">{digest}</span></p>}
    </div>
  );
}

export const ERROR_TITLE = "Something went wrong";
export const ERROR_MESSAGE = "Kuch gadbad ho gayi. Please try again. Your saved work is safe.";
