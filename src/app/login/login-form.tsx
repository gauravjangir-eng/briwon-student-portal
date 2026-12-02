"use client";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/client";
import { ErrorNote } from "@/components/ui/misc";
import { signIn } from "@/lib/actions/auth";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, null);
  return (
    <form action={action} className="space-y-4">
      {state && !state.ok && <ErrorNote message={state.message ?? "Sign in failed"} />}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email or username" name="login" error={state?.errors?.login} hint="Your username or Student ID works too, e.g. rahul.sharma or BRI-2026-0001">
        <Input id="login" name="login" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required placeholder="you@example.com or username" />
      </Field>
      <Field label="Password" name="password" error={state?.errors?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
