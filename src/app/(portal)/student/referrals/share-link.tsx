"use client";
import { useState } from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { whatsappShareUrl } from "@/lib/referrals";

export function ShareLink({ link, name }: { link: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the link and copy it.");
    }
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Join Briwon Academy", url: link }); } catch { /* closed */ }
    } else copy();
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input readOnly value={link} aria-label="Your referral link" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs sm:text-sm" />
        <Button type="button" variant="outline" onClick={copy} aria-label="Copy link">{copied ? <Check /> : <Copy />}<span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span></Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild><a href={whatsappShareUrl(link, name)} target="_blank" rel="noopener noreferrer"><MessageCircle /> Share on WhatsApp</a></Button>
        <Button type="button" variant="outline" onClick={share}><Share2 /> Share</Button>
      </div>
    </div>
  );
}
