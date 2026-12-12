"use server";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { clientIpFromHeaders } from "@/lib/network";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { normalizeReferralCode } from "@/lib/referrals";
import { referralSchema, referralUpdateSchema } from "@/lib/validation";
import { dbError, fail, ok, parseForm, type ActionResult } from "./result";

type Prev = ActionResult | null;

// Limits for the public form, which anyone with a link can open.
const PER_IP = { max: 5, minutes: 60 };
const PER_REFERRER = { max: 30, minutes: 24 * 60 };

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").slice(-10);

/** Public form behind /refer/<code>. Runs with the service role after checking the code and rate limits. */
export async function submitReferral(_: Prev, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(referralSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const code = normalizeReferralCode(v.code);
  if (!code) return fail("This referral link is not valid. Ask your friend to send it again.");
  if (!hasServiceRoleKey()) return fail("The form is not available right now. Please try again later.");

  const supabase = createAdminClient();
  const { data: owner } = await supabase.from("referral_codes")
    .select("student_id, students(id, phone, status, archived_at)").eq("code", code).maybeSingle();
  const student = owner?.students;
  if (!student || student.archived_at || student.status !== "active") {
    return fail("This referral link is no longer active. Please contact Briwon Academy directly.");
  }
  if (digits(student.phone) && digits(student.phone) === digits(v.phone)) {
    return fail("You cannot refer yourself. Share this link with a friend instead.", { phone: ["This is the student's own number"] });
  }

  const h = await headers();
  // Same trusted reading as sign-in and the join form (Vercel sets x-real-ip; the browser cannot).
  const ip = clientIpFromHeaders(h) ?? "unknown";
  const ipHash = createHash("sha256").update(`briwon-referral:${ip}`).digest("hex");
  const since = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const [{ count: byIp }, { count: byReferrer }] = await Promise.all([
    supabase.from("referrals").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since(PER_IP.minutes)),
    supabase.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_student_id", student.id).gte("created_at", since(PER_REFERRER.minutes)),
  ]);
  if ((byIp ?? 0) >= PER_IP.max || (byReferrer ?? 0) >= PER_REFERRER.max) {
    return fail("Too many forms were sent just now. Please wait a while and try again.");
  }

  // Only accept a course that is actually offered.
  let courseId: string | null = null;
  if (v.course_id) {
    const { data: course } = await supabase.from("courses").select("id").eq("id", v.course_id).eq("status", "active").maybeSingle();
    courseId = course?.id ?? null;
  }

  const { error } = await supabase.from("referrals").insert({
    referrer_student_id: student.id, full_name: v.full_name, phone: v.phone, email: v.email ?? null,
    city: v.city ?? null, course_id: courseId, message: v.message ?? null, ip_hash: ipHash,
  });
  if (error?.code === "23505") return ok("We already have your details. The Briwon team will contact you soon.");
  if (error) return dbError(error);

  // Let the admins know (best effort).
  const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin").eq("is_active", true);
  if (admins?.length) {
    await supabase.from("notifications").insert(admins.map((a) => ({
      recipient_id: a.id, type: "referral", title: "New student referral",
      body: `${v.full_name} filled the referral form.`, link: "/admin/referrals",
    })));
  }
  return ok("Thank you! The Briwon team will contact you soon.");
}

/** Admin: move a referral along and keep a short note. */
export async function updateReferral(_: Prev, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = parseForm(referralUpdateSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("referrals")
    .update({ status: v.status, admin_note: v.admin_note ?? null }).eq("id", v.id).select("id").maybeSingle();
  if (error) return dbError(error);
  if (!data) return fail("Referral not found.");
  return ok("Referral updated.");
}
