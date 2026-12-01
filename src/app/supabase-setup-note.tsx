import { InfoNote } from "@/components/ui/misc";
import { isSupabaseConfigured, supabaseProblems } from "@/lib/env";

/**
 * Shown on the sign-in pages only when this build's Supabase settings are missing or unusable.
 * Names the variable that needs attention, never its value.
 */
export function SupabaseSetupNote() {
  if (isSupabaseConfigured) return null;
  return (
    <div className="mb-6">
      <InfoNote tone="amber">
        <p>This deployment is not connected to Supabase, so sign-in and email links cannot work yet:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {supabaseProblems.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <p className="mt-2">
          Fix it in <code>.env.local</code> locally, or in Vercel → Settings → Environment Variables for this environment (Production or Preview), then redeploy. These values are built into the app, so a deployment made before they were fixed keeps showing this message.
        </p>
      </InfoNote>
    </div>
  );
}
