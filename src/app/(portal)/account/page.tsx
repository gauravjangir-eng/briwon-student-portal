import { requireRole } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { changePassword } from "@/lib/actions/common";
import { sendMyResetLink, signOutEverywhere } from "@/lib/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { formatDateTime, humanize } from "@/lib/utils";
import { TwoStepCard } from "./two-step";

export const metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ missing?: string; mfa?: string }> }) {
  const user = await requireRole();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: history }, { data: equipment }] = await Promise.all([
    supabase.from("security_events").select("id, event_type, user_agent, created_at").eq("profile_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.rpc("my_assets"),
  ]);
  const withMe = (equipment ?? []).filter((e) => !e.returned_at);
  // ?mfa=required also counts: after sign-in the redirect here can render before the rule is re-read.
  const mustSetUp = user.role === "admin" && !user.hasMfa && (user.mfaSetupRequired || sp.mfa === "required");
  const twoStep = (
    <Card id="two-step" className={mustSetUp ? "mb-6 max-w-lg ring-2 ring-amber-300" : "mt-6 max-w-lg"}>
      <CardHeader title="Two-step sign-in" description="A code from an authenticator app on your phone, asked for after your password." />
      <CardBody><TwoStepCard enabled={user.hasMfa} recommended={user.role === "admin"} /></CardBody>
    </Card>
  );
  return (
    <>
      <PageHeader title="Account & security" description={`${user.email}${user.username ? ` · username ${user.username}` : ""} · ${user.role}`} />
      {mustSetUp && (
        <div className="mb-6" data-testid="mfa-required">
          <InfoNote tone="amber">
            <b>Two-step sign-in is required for admin accounts.</b> Set it up below with an authenticator app (Google Authenticator, Microsoft Authenticator or Authy). The rest of the admin panel opens as soon as it is done. This protects student and fee data even if your password leaks.
          </InfoNote>
        </div>
      )}
      {mustSetUp && twoStep}
      {sp.missing && <div className="mb-6"><InfoNote tone="amber">Your sign-in is not linked to a student record yet, so the student pages cannot open. Ask the academy office to invite this email as a Student (Admin → User management → Invite user); it links automatically.</InfoNote></div>}
      <Card className="max-w-lg">
        <CardHeader title="Change password" description="Your password is private. Academy staff can never see it." />
        <CardBody>
          <ActionForm action={changePassword} resetOnSuccess>
            <FormField label="Current password" name="current" required><Input id="current" name="current" type="password" autoComplete="current-password" /></FormField>
            <FormField label="New password" name="password" required hint="At least 8 characters with a letter and a number"><Input id="password" name="password" type="password" autoComplete="new-password" /></FormField>
            <FormField label="Confirm new password" name="confirm" required><Input id="confirm" name="confirm" type="password" autoComplete="new-password" /></FormField>
            <div className="flex justify-end"><SubmitButton>Change password</SubmitButton></div>
          </ActionForm>
          <ActionForm action={sendMyResetLink} className="mt-4 border-t border-line pt-4">
            <p className="text-sm text-muted">Don&apos;t know your current password (for example, you never set one)? We can email you a link to set a new one.</p>
            <SubmitButton variant="outline" size="sm">Email me a reset link</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      {!mustSetUp && twoStep}
      <Card className="mt-6 max-w-lg">
        <CardHeader title="Recent sign-in activity" description="If you see a sign-in you do not recognise, change your password and sign out everywhere." />
        {!history?.length ? <CardBody><p className="text-sm text-muted">No activity recorded yet.</p></CardBody> : (
          <ul className="divide-y divide-line text-sm">
            {history.map((h) => <li key={h.id} className="px-5 py-2.5"><span className={h.event_type === "login_failed" || h.event_type === "device_blocked" ? "font-semibold text-red-700" : "font-medium"}>{humanize(h.event_type)}</span> <span className="text-xs text-muted">· {formatDateTime(h.created_at)}</span>{h.user_agent && <span className="block truncate text-xs text-muted">{h.user_agent}</span>}</li>)}
          </ul>
        )}
        <CardBody className="border-t border-line">
          <form action={signOutEverywhere}><Button type="submit" variant="outline">Sign out on all devices</Button></form>
        </CardBody>
      </Card>
      {!!withMe.length && (
        <Card className="mt-6 max-w-lg">
          <CardHeader title="Academy equipment with you" description="Return it to the office when asked. Report damage or loss straight away." />
          <ul className="divide-y divide-line">
            {withMe.map((e) => (
              <li key={e.asset_tag} className="px-5 py-3 text-sm">
                <p className="font-medium">{e.name} <span className="font-mono text-xs text-muted">{e.asset_tag}</span></p>
                <p className="text-xs text-muted">{e.brand_model ? `${e.brand_model} · ` : ""}{e.serial_number ? `SN ${e.serial_number} · ` : ""}since {formatDateTime(e.assigned_at)}{e.due_back ? ` · due back ${e.due_back}` : ""}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
