"use client";
import { useActionState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startPanelView } from "@/lib/actions/panel-view";

/** "View student panel" / "View mentor panel" on a record page (admins only). */
export function OpenPanelButton({ kind, id }: { kind: "student" | "trainer"; id: string }) {
  const [, action, pending] = useActionState(startPanelView, null);
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" disabled={pending}><Eye /> {kind === "student" ? "View student panel" : "View mentor panel"}</Button>
    </form>
  );
}

/**
 * A person's name that opens their panel when clicked (admins only, read-only preview, logged in the
 * audit log as `panel_view`). Used in User management, where the name is the quickest way in.
 */
export function OpenPanelName({ kind, id, name }: { kind: "student" | "trainer"; id: string; name: string }) {
  const [state, action, pending] = useActionState(startPanelView, null);
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} title={kind === "student" ? "Open this student's panel" : "Open this mentor's panel"}
        className="group inline-flex items-center gap-1.5 text-left font-semibold text-ink hover:text-brand-600 disabled:opacity-60">
        <span className="underline decoration-brand-200 decoration-dotted underline-offset-4 group-hover:decoration-brand-500">{name}</span>
        <Eye className="size-3.5 shrink-0 text-brand-400 group-hover:text-brand-600" aria-hidden />
        <span className="sr-only">{pending ? " (opening panel…)" : " (open panel)"}</span>
      </button>
      {state && !state.ok && <p className="text-xs text-red-600" role="alert">{state.message}</p>}
    </form>
  );
}

/** Small eye button next to a name in lists: opens that person's panel. */
export function OpenPanelIcon({ kind, id, name }: { kind: "student" | "trainer"; id: string; name: string }) {
  const [, action, pending] = useActionState(startPanelView, null);
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} aria-label={`Open ${name}'s panel`} title="Open panel"
        className="grid size-8 place-items-center rounded-lg border border-line bg-white text-brand-600 hover:border-brand-200 hover:bg-brand-50 disabled:opacity-60">
        <Eye className="size-4" aria-hidden />
      </button>
    </form>
  );
}
