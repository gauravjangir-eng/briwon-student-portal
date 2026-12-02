"use client";
import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { submitReferral } from "@/lib/actions/referrals";
import type { ActionResult } from "@/lib/actions/result";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function ReferralForm({ code, courses }: { code: string; courses: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(submitReferral, null);
  if (state?.ok) {
    return (
      <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800" role="status">
        <CheckCircle2 className="mb-2 size-6" />
        <p className="font-semibold">{state.message}</p>
      </div>
    );
  }
  const err = (k: string) => state?.errors?.[k];
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="code" value={code} />
      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <Field label="Full name" name="full_name" required error={err("full_name")}>
        <Input id="full_name" name="full_name" autoComplete="name" required maxLength={120} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone (WhatsApp)" name="phone" required error={err("phone")}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" />
        </Field>
        <Field label="Email" name="email" error={err("email")}>
          <Input id="email" name="email" type="email" autoComplete="email" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" name="city" error={err("city")}>
          <Input id="city" name="city" autoComplete="address-level2" maxLength={80} />
        </Field>
        <Field label="Course you are interested in" name="course_id" error={err("course_id")}>
          <Select id="course_id" name="course_id" defaultValue="">
            <option value="">Not sure yet</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Anything you want to ask?" name="message" error={err("message")}>
        <Textarea id="message" name="message" maxLength={1000} />
      </Field>
      {state && !state.ok && state.message && <p className="text-sm text-red-600" role="alert">{state.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Send my details</Button>
      <p className="text-center text-xs text-muted">Your details are shared only with Briwon Academy.</p>
    </form>
  );
}
