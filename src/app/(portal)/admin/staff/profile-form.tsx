import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveStaffProfile } from "@/lib/actions/staff";
import { EMPLOYMENT_TYPES } from "@/lib/erp-validation";
import { humanize } from "@/lib/utils";

export type StaffProfile = {
  employment_type: string | null; joining_date: string | null; qualifications: string | null; experience_years: number | null;
  skills: string[]; bio: string | null; max_weekly_hours: number | null; admin_notes: string | null;
} | null;

/** Admin sees every HR field; a mentor sees only bio, skills and qualifications. */
export function StaffProfileForm({ trainerId, p, admin }: { trainerId: string; p: StaffProfile; admin: boolean }) {
  const k = trainerId.slice(0, 8);
  return (
    <ActionForm action={saveStaffProfile} onSuccessClose={admin}>
      <input type="hidden" name="trainer_id" value={trainerId} />
      {admin && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Employment" name="employment_type"><Select id={`et-${k}`} name="employment_type" defaultValue={p?.employment_type ?? ""}><option value="">Not recorded</option>{EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></FormField>
          <FormField label="Joining date" name="joining_date"><Input id={`jd-${k}`} name="joining_date" type="date" defaultValue={p?.joining_date ?? ""} /></FormField>
          <FormField label="Experience (years)" name="experience_years"><Input id={`ex-${k}`} name="experience_years" type="number" step="0.5" min={0} max={60} defaultValue={p?.experience_years ?? ""} /></FormField>
          <FormField label="Max teaching hours / week" name="max_weekly_hours"><Input id={`mh-${k}`} name="max_weekly_hours" type="number" min={1} max={80} defaultValue={p?.max_weekly_hours ?? ""} /></FormField>
        </div>
      )}
      <FormField label="Qualifications" name="qualifications"><Textarea id={`q-${k}`} name="qualifications" maxLength={1000} defaultValue={p?.qualifications ?? ""} /></FormField>
      <FormField label="Skills" name="skills" hint="Comma separated"><Input id={`sk-${k}`} name="skills" maxLength={800} defaultValue={p?.skills.join(", ") ?? ""} /></FormField>
      <FormField label="Short bio" name="bio"><Textarea id={`b-${k}`} name="bio" maxLength={1500} defaultValue={p?.bio ?? ""} /></FormField>
      {admin && <FormField label="Admin notes (only admins see these)" name="admin_notes"><Textarea id={`an-${k}`} name="admin_notes" maxLength={2000} defaultValue={p?.admin_notes ?? ""} /></FormField>}
      <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
    </ActionForm>
  );
}
