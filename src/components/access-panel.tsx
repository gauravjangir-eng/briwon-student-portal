"use client";
import { useActionState, useEffect, useState } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/client";
import type { ActionResult } from "@/lib/actions/result";

/** Same shape as AccessShare in lib/invites.ts (kept here so this client file imports no server code). */
export type AccessShareData = {
  text: string;
  whatsappUrl: string;
  mailtoUrl: string;
  setupLink: string | null;
  emailed: boolean;
  phone: string | null;
  email: string;
  name: string;
};

export const accessFrom = (s: ActionResult | null | undefined): AccessShareData | null =>
  (s?.ok && s.data?.access ? (s.data.access as AccessShareData) : null);

/**
 * After access is given: shows whether the email went out, and one-click buttons to send the
 * "aapko access diya gaya hai" message on WhatsApp (free wa.me link) and from the admin's own mail app.
 */
export function AccessPanel({ access }: { access: AccessShareData }) {
  const name = access.name;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(access.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-3">
      <p className="text-sm font-semibold text-green-900">
        {access.emailed ? `Access email sent to ${access.email}.` : `No email went out yet. Send ${name} the message below.`}
      </p>
      <p className="text-xs text-green-900">
        {access.phone ? "Send the same message on WhatsApp too: it opens WhatsApp with the message ready, you only press Send." : "No phone number saved, so WhatsApp will ask whom to send it to."}
      </p>
      <textarea readOnly value={access.text} rows={7} aria-label="Access message" onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-lg border border-line bg-white p-2 text-xs" />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={access.whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle /> Send on WhatsApp</a>
        </Button>
        {!access.emailed && (
          <Button asChild size="sm" variant="outline">
            <a href={access.mailtoUrl}><Mail /> Send by email</a>
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={copy}>{copied ? <Check /> : <Copy />} Copy message</Button>
      </div>
      {access.setupLink && <p className="text-xs text-amber-900">The set-password link in this message works once and expires. Send it only to {name}.</p>}
    </div>
  );
}

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

/** Button that runs an invite action and then shows the AccessPanel (WhatsApp + email) in place. */
export function InviteButton({ action, fields, label, pendingText = "Sending…", size = "sm", className }: {
  action: Action; fields: Record<string, string>; label: React.ReactNode; pendingText?: string; size?: "sm" | "md"; className?: string;
}) {
  const [state, run] = useActionState(action, null);
  const router = useRouter();
  const access = accessFrom(state);
  useEffect(() => {
    if (!state) return;
    if (state.ok) { if (state.message) toast.success(state.message); router.refresh(); } else if (state.message) toast.error(state.message);
  }, [state, router]);
  if (access) return <AccessPanel access={access} />;
  return (
    <form action={run}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant="outline" size={size} pendingText={pendingText} className={className}>{label}</SubmitButton>
    </form>
  );
}
