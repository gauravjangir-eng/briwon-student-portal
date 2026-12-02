"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { BusyProvider, SubmitButton, useKeepFormValues, useUploadingSubmit } from "@/components/ui/client";
import { InfoNote } from "@/components/ui/misc";
import { admitStudent, checkAdmissionEmail } from "@/lib/actions/admin";
import { todayInAcademy } from "@/lib/utils";
import { CredentialsPanel } from "../../users/user-actions";
import { Button } from "@/components/ui/button";

export type AdmissionInitial = { lead_id: string; full_name: string; email: string | null; phone: string; course_id: string | null };
type Props = { courses: { id: string; name: string; fee: number }[]; batches: { id: string; label: string; course_id: string }[]; canInvite: boolean; initial?: AdmissionInitial; studentId: string };

export function AdmissionForm({ courses, batches, canInvite, initial, studentId }: Props) {
  const [state, action, isPending] = useActionState(admitStudent, null);
  const { onSubmit, busy } = useUploadingSubmit(action, isPending);
  const initialCourse = initial?.course_id && courses.some((c) => c.id === initial.course_id) ? initial.course_id : "";
  const [course, setCourse] = useState(initialCourse);
  const [fee, setFee] = useState(initialCourse ? String(courses.find((c) => c.id === initialCourse)!.fee) : "");
  const router = useRouter();
  const { ref } = useKeepFormValues();
  const e = state?.errors ?? {};
  // Login access: generate username + password now (default), email an invitation, or decide later.
  const [loginMode, setLoginMode] = useState<"password" | "invite" | "later">(canInvite ? "password" : "later");
  const invite = loginMode !== "later";
  const [created, setCreated] = useState<{ studentId: string; credentials: Record<string, string>; message?: string } | null>(null);
  // Existing-account check as soon as the email is entered (the server checks again on submit).
  const [emailCheck, setEmailCheck] = useState<Awaited<ReturnType<typeof checkAdmissionEmail>> | null>(null);
  const [checking, setChecking] = useState(false);
  const onEmailBlur = async (ev: React.FocusEvent<HTMLInputElement>) => {
    const value = ev.target.value.trim();
    if (!value.includes("@")) { setEmailCheck(null); return; }
    setChecking(true);
    try { setEmailCheck(await checkAdmissionEmail(value)); } catch { setEmailCheck(null); } finally { setChecking(false); }
  };
  const emailError = e.email ?? (emailCheck?.status === "blocked" ? [emailCheck.message] : undefined);
  const emailHint = checking ? "Checking for an existing account…" : emailCheck && emailCheck.status !== "blocked" && emailCheck.message ? emailCheck.message : "Used for the account invitation";

  useEffect(() => {
    if (!state) return;
    if (state.ok && state.data?.credentials) {
      // Show the username + password once before leaving the page.
      toast.success(state.message);
      setCreated({ studentId: String(state.data.studentId), credentials: state.data.credentials as Record<string, string>, message: state.message });
    } else if (state.ok) { toast.success(state.message); router.push(`/students/${state.data?.studentId}`); }
    else toast.error(state.message);
  }, [state, router]);

  if (created) {
    return (
      <Card className="max-w-xl">
        <CardHeader title="Student admitted" description={created.message} />
        <CardBody className="space-y-4">
          <CredentialsPanel data={created.credentials} />
          <Button onClick={() => router.push(`/students/${created.studentId}`)}>Open student profile</Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <BusyProvider value={busy}>
    <form ref={ref} action={action} onSubmit={onSubmit} className="space-y-6" noValidate>
      <input type="hidden" name="student_id" value={studentId} />
      {initial && <input type="hidden" name="lead_id" value={initial.lead_id} />}
      <Card>
        <CardHeader title="Student details" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="full_name" required error={e.full_name}><Input id="full_name" name="full_name" autoComplete="off" defaultValue={initial?.full_name} /></Field>
          <Field label="Email" name="email" required error={emailError} hint={emailHint}>
            <Input id="email" name="email" type="email" defaultValue={initial?.email ?? ""} onBlur={onEmailBlur} onChange={() => emailCheck && setEmailCheck(null)} />
          </Field>
          {emailCheck?.status === "blocked" && emailCheck.studentId && (
            <p className="-mt-2 text-sm sm:col-span-2"><a className="font-medium text-brand-600 hover:underline" href={`/students/${emailCheck.studentId}`}>Open the existing student profile</a></p>
          )}
          <Field label="Phone number" name="phone" required error={e.phone}><Input id="phone" name="phone" type="tel" placeholder="+91 98xxx xxxxx" defaultValue={initial?.phone} /></Field>
          <Field label="Date of birth" name="date_of_birth" error={e.date_of_birth}><Input id="date_of_birth" name="date_of_birth" type="date" /></Field>
          <Field label="Address" name="address" className="sm:col-span-2" error={e.address}><Textarea id="address" name="address" className="min-h-20" /></Field>
          <Field label="Emergency contact name" name="emergency_contact_name" required error={e.emergency_contact_name}><Input id="emergency_contact_name" name="emergency_contact_name" /></Field>
          <Field label="Emergency contact phone" name="emergency_contact_phone" required error={e.emergency_contact_phone}><Input id="emergency_contact_phone" name="emergency_contact_phone" type="tel" /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Course, batch & fees" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Course" name="course_id" required error={e.course_id}>
            <Select id="course_id" name="course_id" value={course} onChange={(ev) => { setCourse(ev.target.value); const c = courses.find((x) => x.id === ev.target.value); if (c) setFee(String(c.fee)); }}>
              <option value="" disabled>Select a course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Batch" name="batch_id" required error={e.batch_id} hint={course && !batches.some((b) => b.course_id === course) ? "No open batches for this course. Create one first." : undefined}>
            <Select id="batch_id" name="batch_id" defaultValue="" key={course} disabled={!course}>
              <option value="" disabled>{course ? "Select a batch" : "Choose a course first"}</option>
              {batches.filter((b) => b.course_id === course).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </Select>
          </Field>
          <Field label="Admission date" name="admission_date" required error={e.admission_date}><Input id="admission_date" name="admission_date" type="date" defaultValue={todayInAcademy()} /></Field>
          <Field label="Student status" name="status" error={e.status}>
            <Select id="status" name="status" defaultValue="active"><option value="active">Active</option><option value="inactive">Inactive</option></Select>
          </Field>
          <Field label="Fee amount (₹)" name="fee_amount" required error={e.fee_amount} hint="Defaults to the course fee. Status starts as Pending until a payment is recorded.">
            <Input id="fee_amount" name="fee_amount" type="number" min={0} step="1" value={fee} onChange={(ev) => setFee(ev.target.value)} />
          </Field>
          <Field label="Fee due date" name="fee_due" error={e.fee_due}><Input id="fee_due" name="fee_due" type="date" /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Admission documents" description="PDF, PNG, JPG or WEBP up to 10 MB each. Stored privately." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          {[["doc_id_proof", "ID proof"], ["doc_photo", "Profile photo (image)"], ["doc_education", "Education certificate"], ["doc_admission_form", "Signed admission form"]].map(([n, l]) => (
            <Field key={n} label={l} name={n}><Input id={n} name={n} type="file" accept={n === "doc_photo" ? ".png,.jpg,.jpeg,.webp" : ".pdf,.png,.jpg,.jpeg,.webp"} className="py-1.5"
              data-bucket="student-files" data-folder={`${studentId}/documents`} data-allowed={n === "doc_photo" ? "png,jpg,webp" : "pdf,png,jpg,webp"} /></Field>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          {canInvite ? (
            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-semibold">Portal login</legend>
              {([
                ["password", "Generate login ID & password now (shown once, to share on WhatsApp)"],
                ["invite", "Email an invitation to set their own password"],
                ["later", "Decide later (from User management)"],
              ] as const).map(([value, label]) => (
                <label key={value} className="flex items-center gap-3">
                  <input type="radio" name="login_mode" value={value} checked={loginMode === value} onChange={() => setLoginMode(value)} className="size-4 accent-brand-700" />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : <InfoNote tone="amber">Login creation is disabled until <code>SUPABASE_SERVICE_ROLE_KEY</code> is configured. You can create the login later from the student profile.</InfoNote>}
          <SubmitButton size="lg" pendingText={invite && emailCheck?.status !== "link" ? "Creating account…" : "Saving…"} disabled={emailCheck?.status === "blocked"}>
            {canInvite && invite && emailCheck?.status !== "link" ? (loginMode === "password" ? "Add student & create login" : "Create account & send invitation") : "Add student"}
          </SubmitButton>
        </CardBody>
      </Card>
    </form>
    </BusyProvider>
  );
}
