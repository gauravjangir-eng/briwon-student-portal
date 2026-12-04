"use client";
import { useActionState, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { startPanelView } from "@/lib/actions/panel-view";

type Person = { id: string; name: string; code: string | null; group: string };

/** Pick a student or mentor and open their panel. */
export function PanelForm({ kind, people }: { kind: "student" | "trainer"; people: Person[] }) {
  const [state, action, pending] = useActionState(startPanelView, null);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? people.filter((p) => `${p.name} ${p.code ?? ""} ${p.group}`.toLowerCase().includes(t)) : people;
  }, [people, q]);
  const label = kind === "student" ? "student" : "mentor";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === "student" ? "Search name, Student ID or batch" : "Search name or Mentor ID"} aria-label={`Search ${label}s`} />
      {/* Only one match (e.g. one mentor, or a search that finds one person): pick it, so one tap opens the panel. */}
      <Select key={list.length === 1 ? list[0]!.id : "many"} name="id" defaultValue={list.length === 1 ? list[0]!.id : ""} aria-label={`Choose a ${label}`} required>
        <option value="" disabled>{list.length ? `Choose a ${label} (${list.length})` : `No ${label} matches`}</option>
        {list.map((p) => <option key={p.id} value={p.id}>{p.name}{p.code ? ` · ${p.code}` : ""}{p.group ? ` · ${p.group}` : ""}</option>)}
      </Select>
      {state && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}
      <Button type="submit" disabled={pending || !people.length} className="w-full"><Eye /> {pending ? "Opening…" : `Open ${label} panel`}</Button>
    </form>
  );
}
