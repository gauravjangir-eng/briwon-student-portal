"use client";
import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const LINKS = [
  { as: "", label: "Students" },
  { as: "mentor", label: "Mentors" },
  { as: "admin", label: "Staff / Admin" },
] as const;

/** The one signup link to share. Built from the portal's own address (NEXT_PUBLIC_SITE_URL), never a vercel.app preview. */
export function ShareJoinLink({ siteUrl }: { siteUrl: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const linkFor = (as: string) => `${siteUrl}/join${as ? `?as=${as}` : ""}`;
  const message = (as: string) => `Namaste! Briwon Academy portal ka login lene ke liye yeh form bhariye:\n${linkFor(as)}\n\nApproval ke baad aapko username aur password WhatsApp par mil jayega.`;
  const copy = async (as: string) => {
    try {
      await navigator.clipboard.writeText(linkFor(as));
      setCopied(as);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Could not copy. Select the link and copy it by hand.");
    }
  };
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {LINKS.map((l) => (
        <div key={l.as} className="rounded-xl border border-line p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{l.label}</p>
          <p className="mt-1 truncate font-mono text-xs" title={linkFor(l.as)}>{linkFor(l.as)}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" type="button" onClick={() => copy(l.as)}>{copied === l.as ? <Check /> : <Copy />} Copy</Button>
            <a href={`https://wa.me/?text=${encodeURIComponent(message(l.as))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700"><MessageCircle className="size-3.5" /> WhatsApp</a>
          </div>
        </div>
      ))}
    </div>
  );
}
