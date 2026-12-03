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
