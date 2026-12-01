import { InfoNote } from "@/components/ui/misc";
import { isSupabaseConfigured } from "@/lib/env";

/** Shown on the sign-in pages when this build has no Supabase URL or public key. */
export function SupabaseSetupNote() {
  if (isSupabaseConfigured) return null;
  return (
    <div className="mb-6">
      <InfoNote tone="amber">
        This deployment is not connected to Supabase, so sign-in and email links cannot work yet. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (or <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>) (in <code>.env.local</code> locally, or in Vercel for this environment) and redeploy: these values are built into the app, so a deployment made before they were added keeps showing this.
      </InfoNote>
    </div>
  );
}
