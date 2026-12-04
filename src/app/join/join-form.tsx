"use client";
import { useActionState, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { submitJoinRequest } from "@/lib/actions/join";
import type { ActionResult } from "@/lib/actions/result";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Role = "student" | "mentor" | "admin";
const ROLES: { value: Role; label: string }[] = [
  { value: "student", label: "Student" }, { value: "mentor", label: "Mentor" }, { value: "admin", label: "Staff / Admin" },
];

export function JoinForm({ defaultRole, courses }: { defaultRole: Role; courses: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(submitJoinRequest, null);
  const [role, setRole] = useState<Role>(defaultRole);
  if (state?.ok) {
    return (
      <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800" role="status" data-testid="join-result">
        <CheckCircle2 className="mb-2 size-6" />
        <p className="font-semibold">{state.message}</p>
      </div>
    );
  }
  const err = (k: string) => state?.errors?.[k];
  return (
    <form action={action} className="mt-6 space-y-4">
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">I am joining as</legend>
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((r) => (
            <label key={r.value} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold", role === r.value ? "border-brand-600 bg-brand-50 text-brand-800" : "border-line text-ink hover:bg-slate-50")}>
              <input type="radio" name="requested_role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Full name" name="full_name" required error={err("full_name")}>
        <Input id="full_name" name="full_name" autoComplete="name" required maxLength={120} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone (WhatsApp)" name="phone" required error={err("phone")}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" />
        </Field>
        <Field label="Email" name="email" required error={err("email")}>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
      </div>
      {role === "student" && courses.length > 0 && (
        <Field label="Course" name="course_id" error={err("course_id")}>
          <Select id="course_id" name="course_id" defaultValue="">
            <option value="">Not sure yet</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Anything the team should know?" name="message" error={err("message")}>
        <Textarea id="message" name="message" maxLength={1000} />
      </Field>
      {state && !state.ok && state.message && <p className="text-sm text-red-600" role="alert" data-testid="join-result">{state.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Request access</Button>
      <p className="text-center text-xs text-muted">Your details are shared only with Briwon Academy.</p>
    </form>
  );
}
