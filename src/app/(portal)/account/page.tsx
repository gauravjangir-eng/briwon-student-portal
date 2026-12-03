import { requireRole } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { InfoNote, PageHeader } from "@/components/ui/misc";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input } from "@/components/ui/input";
import { changePassword } from "@/lib/actions/common";
import { sendMyResetLink } from "@/lib/actions/auth";
import { TwoStepCard } from "./two-step";

export const metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ missing?: string }> }) {
  const user = await requireRole();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Account & security" description={`${user.email}${user.username ? ` · username ${user.username}` : ""} · ${user.role}`} />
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
      <Card className="mt-6 max-w-lg">
        <CardHeader title="Two-step sign-in" description="A code from an authenticator app on your phone, asked for after your password." />
        <CardBody><TwoStepCard enabled={user.hasMfa} recommended={user.role === "admin"} /></CardBody>
      </Card>
    </>
  );
}
