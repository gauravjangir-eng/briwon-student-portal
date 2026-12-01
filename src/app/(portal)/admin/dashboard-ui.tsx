"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AlertTriangle, Loader2, RotateCw } from "lucide-react";

/** Shown inside a dashboard card when its data could not be loaded. */
export function SectionError({ what }: { what: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-red-600"><AlertTriangle className="size-5" aria-hidden /></span>
      <p className="text-sm font-medium text-ink">Couldn&apos;t load {what}</p>
      <p className="max-w-xs text-xs text-muted">The database didn&apos;t answer. Check your connection and try again.</p>
      <button type="button" onClick={() => start(() => router.refresh())} disabled={pending}
        className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-brand-50 disabled:opacity-60">
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCw className="size-3.5" />} Try again
      </button>
    </div>
  );
}
