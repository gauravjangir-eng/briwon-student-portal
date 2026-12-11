import { z } from "zod";

const phone = z.string("Enter a valid phone number").regex(/^[+\d][\d\s-]{6,18}$/, "Enter a valid phone number");
const optPhone = phone.optional();
const date = z.string("Enter a valid date").regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");
const uuid = z.guid("Select a value");
const money = z.coerce.number({ message: "Enter an amount" }).min(0, "Must be 0 or more").max(10_000_000, "Amount is too large");
const url = z.url("Enter a full link starting with https://").refine((v) => /^https?:\/\//i.test(v), "Link must start with http:// or https://");

export const STUDENT_STATUSES = ["active", "inactive", "graduated", "withdrawn", "suspended"] as const;

export const admissionSchema = z.object({
  full_name: z.string().min(2, "Enter the full name").max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone,
  date_of_birth: date.optional(),
  course_id: uuid,
  batch_id: uuid,
  admission_date: date,
  address: z.string().max(500).optional(),
  emergency_contact_name: z.string("Enter a contact name").min(2, "Enter a contact name").max(120),
  emergency_contact_phone: phone,
  fee_amount: money,
  fee_due: date.optional(),
  status: z.enum(STUDENT_STATUSES).default("active"),
  send_invite: z.string().optional(),
  /**
   * "credentials": create the login now (username + temporary password, shown to the admin once);
   * "invite": email an activation link (+ WhatsApp message); "later": no login yet.
   */
  login_mode: z.enum(["credentials", "invite", "later"]).optional(),
  lead_id: z.guid().optional(),
  // Chosen by the admission page so documents can be uploaded into the student's folder first
  student_id: z.guid(),
});

export const studentUpdateSchema = z.object({
  id: uuid,
  full_name: z.string().min(2).max(120),
  email: z.email().transform((v) => v.toLowerCase()),
  phone,
  date_of_birth: date.optional(),
  address: z.string().max(500).optional(),
  emergency_contact_name: z.string().max(120).optional(),
  emergency_contact_phone: optPhone,
  status: z.enum(STUDENT_STATUSES),
});

export const studentSelfSchema = z.object({
  phone,
  address: z.string().max(500).optional(),
  emergency_contact_name: z.string().max(120).optional(),
  emergency_contact_phone: optPhone,
  skills: z.string().max(500).optional(),
  portfolio_url: url.optional(),
  resume_url: url.optional(),
});

export const trainerSchema = z.object({
  id: uuid.optional(),
  full_name: z.string().min(2, "Enter the full name").max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone: optPhone,
  specialization: z.string().max(120).optional(),
  status: z.enum(["active", "inactive"]).default("active"),
});

/** New mentor from Admin → User management. Mentor ID (BRI-M-…) is assigned by the database. */
export const mentorSchema = z.object({
  full_name: z.string().min(2, "Enter the full name").max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone: optPhone,
  specialization: z.string().max(120).optional(),
  batch_ids: z.array(uuid).max(50).default([]),
  send_invite: z.string().optional(),
});

/** Admin → Invite user: one form for admins, mentors and students. Students also need a batch and a phone number. */
export const inviteUserSchema = z.object({
  role: z.enum(["admin", "mentor", "student"], "Choose a role"),
  full_name: z.string().min(2, "Enter the full name").max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone: z.preprocess((v) => (v === "" ? undefined : v), optPhone),
  batch_id: z.preprocess((v) => (v === "" ? undefined : v), uuid.optional()),
  /** Students and mentors: create username + password now (default) or send an activation email. */
  login: z.enum(["credentials", "invite"]).default("credentials"),
}).superRefine((v, ctx) => {
  if (v.role === "student" && !v.batch_id) ctx.addIssue({ code: "custom", path: ["batch_id"], message: "Choose the student's batch" });
  if (v.role === "student" && !v.phone) ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter the student's phone number" });
});

/** "Set username & password" in Login & access: chosen by the admin. */
export const manualLoginSchema = z.object({
  kind: z.enum(["student", "mentor"]),
  id: uuid,
  username: z.string().trim().toLowerCase()
    .regex(/^[a-z0-9][a-z0-9._]{2,31}$/, "3 to 32 characters: small letters, numbers, dot or underscore; start with a letter or number"),
  password: z.string().min(8, "Use at least 8 characters").max(72, "At most 72 characters").regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number"),
  must_change: z.string().optional(),
});

/** Target of an account action on the User management page. */
export const accountTargetSchema = z.object({ kind: z.enum(["student", "mentor"]), id: uuid });

export const courseSchema = z.object({
  id: uuid.optional(),
  code: z.string("Enter a course code").regex(/^[A-Za-z0-9-]{2,20}$/, "2–20 letters, numbers or dashes").transform((v) => v.toUpperCase()),
  name: z.string("Enter the course name").min(2, "Enter the course name").max(150, "Keep the name under 150 characters"),
  description: z.string().max(2000, "Keep the description under 2000 characters").optional(),
  requirements: z.string().max(1000, "Keep the requirements under 1000 characters").optional(),
  // Textarea, one objective per line
  learning_objectives: z.string().optional().transform((v) => (v ?? "").split(/\r?\n/).map((l) => l.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean))
    .pipe(z.array(z.string().max(300, "Keep each objective under 300 characters")).max(30, "Use at most 30 objectives")),
  duration_weeks: z.coerce.number({ message: "Enter the duration in weeks" }).int("Use whole weeks").min(1, "At least 1 week").max(260, "At most 260 weeks"),
  status: z.enum(["active", "archived"]).default("active"),
});

export const moduleSchema = z.object({
  id: uuid.optional(),
  course_id: uuid,
  title: z.string("Enter a module title").min(2, "Enter a module title").max(150, "Keep the title under 150 characters"),
  description: z.string().max(1000, "Keep the description under 1000 characters").optional(),
  position: z.coerce.number({ message: "Enter a position" }).int("Use a whole number").min(1, "Position starts at 1").max(200, "Position is too large"),
});

export const RESOURCE_KINDS = ["video", "reading", "slides", "repository", "tool", "link"] as const;

export const moduleResourceSchema = z.object({
  module_id: uuid,
  course_id: uuid,
  title: z.string("Enter a title").min(2, "Enter a title").max(150, "Keep the title under 150 characters"),
  url,
  kind: z.enum(RESOURCE_KINDS).default("link"),
});

export const LESSON_STATUSES = ["draft", "published"] as const;

export const lessonSchema = z.object({
  id: uuid.optional(),
  module_id: uuid,
  course_id: uuid,
  title: z.string("Enter a lesson title").min(2, "Enter a lesson title").max(150, "Keep the title under 150 characters"),
  summary: z.string().max(500, "Keep the summary under 500 characters").optional(),
  content: z.string().max(20000, "Keep the lesson notes under 20,000 characters").optional(),
  video_url: url.optional(),
  resource_url: url.optional(),
  duration_minutes: z.coerce.number().int("Use whole minutes").min(1, "At least 1 minute").max(600, "At most 600 minutes").optional(),
  // Empty = next free position in the module (worked out on the server).
  position: z.coerce.number({ message: "Enter a position" }).int("Use a whole number").min(1, "Position starts at 1").max(200, "Position is too large").optional(),
  status: z.enum(LESSON_STATUSES).default("draft"),
});

export const lessonProgressSchema = z.object({ lesson_id: uuid, done: z.enum(["1", "0"]) });

export const batchSchema = z.object({
  id: uuid.optional(),
  course_id: z.guid("Select a course"),
  code: z.string("Enter a batch code").regex(/^[A-Za-z0-9-]{2,30}$/, "2–30 letters, numbers or dashes").transform((v) => v.toUpperCase()),
  name: z.string("Enter the batch name").min(2, "Enter the batch name").max(120, "Keep the name under 120 characters"),
  start_date: date,
  end_date: date,
  schedule_days: z.array(z.coerce.number().int().min(0).max(6), "Pick at least one day").min(1, "Pick at least one day"),
  class_start_time: z.string("Enter a start time").regex(/^\d{2}:\d{2}$/, "Enter a start time"),
  class_end_time: z.string("Enter an end time").regex(/^\d{2}:\d{2}$/, "Enter an end time"),
  capacity: z.coerce.number({ message: "Enter the capacity" }).int("Use a whole number").min(1, "At least 1 seat").max(500, "At most 500 seats"),
  location: z.string().max(120, "Keep the location under 120 characters").optional(),
  trainer_id: z.guid().optional(),
  status: z.enum(["planned", "active", "completed", "cancelled"]).default("planned"),
}).refine((v) => v.end_date >= v.start_date, { message: "End date must be after start date", path: ["end_date"] })
  .refine((v) => v.class_end_time > v.class_start_time, { message: "End time must be after start time", path: ["class_end_time"] });

export const sessionSchema = z.object({
  id: uuid.optional(),
  batch_id: uuid,
  module_id: uuid.optional(),
  title: z.string().min(2).max(150),
  date,
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  location: z.string().max(120).optional(),
  meeting_url: url.optional(),
  reschedule_reason: z.string().max(500).optional(),
}).refine((v) => v.end_time > v.start_time, { message: "End time must be after start time", path: ["end_time"] });

export const assignmentSchema = z.object({
  id: uuid.optional(),
  batch_id: uuid,
  module_id: uuid.optional(),
  title: z.string().min(3).max(200),
  description: z.string().max(5000).optional(),
  instructions: z.string().max(10000).optional(),
  assigned_on: date,
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a deadline"),
  max_marks: z.coerce.number().positive().max(1000),
  is_required: z.string().optional().transform((v) => v === "on" || v === "true"),
  submission_types: z.array(z.enum(["text", "file", "url", "project_link"])).min(1, "Pick at least one submission type"),
  late_policy: z.enum(["none", "grace", "always"]),
  status: z.enum(["draft", "published", "archived"]).default("published"),
});

export const reviewSchema = z.object({
  id: uuid,
  decision: z.enum(["under_review", "approved", "revision_required"]),
  marks: z.coerce.number().min(0).max(1000).optional(),
  feedback: z.string().max(5000).optional(),
});

export const projectSchema = z.object({
  id: uuid.optional(),
  batch_id: uuid,
  kind: z.enum(["mini", "capstone"]),
  sequence: z.coerce.number().int().min(1).max(20),
  title: z.string().min(3).max(200),
  description: z.string().max(5000).optional(),
  instructions: z.string().max(10000).optional(),
  start_date: date.optional(),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a deadline"),
  max_marks: z.coerce.number().positive().max(1000),
  requires_presentation: z.string().optional().transform((v) => v === "on" || v === "true"),
  is_team: z.string().optional().transform((v) => v === "on" || v === "true"),
  mentor_id: uuid.optional(),
});

export const ASSESSMENT_TYPES = ["quiz", "practical", "theory", "capstone_presentation", "final"] as const;

export const assessmentSchema = z.object({
  id: uuid.optional(),
  batch_id: uuid,
  title: z.string().min(3).max(200),
  assessment_date: date,
  max_marks: z.coerce.number().positive().max(1000),
  pass_pct: z.coerce.number().min(0).max(100),
  description: z.string().max(5000).optional(),
  instructions: z.string().max(10000).optional(),
  status: z.enum(["scheduled", "completed", "cancelled"]).default("scheduled"),
  // Only the "final" type counts towards certificate eligibility
  assessment_type: z.enum(ASSESSMENT_TYPES, "Choose a type"),
}).transform((v) => ({ ...v, is_final: v.assessment_type === "final" }));

export const paymentSchema = z.object({
  fee_id: uuid,
  amount: z.coerce.number().positive("Enter an amount above 0").max(10_000_000),
  paid_on: date,
  method: z.enum(["cash", "upi", "bank_transfer", "card_pos", "cheque", "other"]),
  reference_number: z.string().max(80).regex(/^[A-Za-z0-9\-/ ]*$/, "Letters, numbers, dashes and slashes only").optional(),
  notes: z.string().max(500).optional(),
});

export const installmentSchema = z.object({
  id: uuid.optional(),
  fee_id: uuid,
  position: z.coerce.number({ message: "Enter a number" }).int("Use a whole number").min(1, "Starts at 1").max(60, "At most 60 installments"),
  label: z.string().max(80, "Keep the label under 80 characters").optional(),
  amount: z.coerce.number({ message: "Enter an amount" }).positive("Enter an amount above 0").max(10_000_000, "Amount is too large"),
  due_date: date,
  notes: z.string().max(500, "Keep notes under 500 characters").optional(),
});

export const internshipSchema = z.object({
  id: uuid.optional(),
  student_id: uuid,
  title: z.string().min(2).max(150),
  organization: z.string().max(150).optional(),
  start_date: date,
  end_date: date.optional(),
  mentor_id: uuid.optional(),
  status: z.enum(["planned", "ongoing", "completed", "terminated"]).default("planned"),
});

export const PLACEMENT_STATUSES = ["preparing", "applied", "interview_scheduled", "interviewed", "selected", "offer_received", "rejected", "placed", "not_placed"] as const;
export const OFFER_STATUSES = ["none", "offered", "accepted", "declined", "withdrawn"] as const;
export const MOCK_INTERVIEW_KINDS = ["technical", "hr", "behavioural", "aptitude", "portfolio", "other"] as const;

export const mockInterviewSchema = z.object({
  id: uuid.optional(),
  student_id: z.guid("Select a student"),
  held_on: date,
  kind: z.enum(MOCK_INTERVIEW_KINDS),
  score: z.coerce.number().int("Whole number").min(0, "0 to 10").max(10, "0 to 10").optional(),
  feedback: z.string("Write feedback").trim().min(10, "Write at least a sentence of feedback").max(3000),
  strengths: z.string().max(2000).optional(),
  improvements: z.string().max(2000).optional(),
});

export const placementSchema = z.object({
  id: uuid.optional(),
  student_id: uuid,
  company: z.string().min(2).max(150),
  job_role: z.string().min(2).max(150),
  status: z.enum(PLACEMENT_STATUSES),
  offer_status: z.enum(OFFER_STATUSES).default("none"),
  applied_on: date.optional(),
  offer_details: z.string().max(2000).optional(),
  outcome: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

export const announcementSchema = z.object({
  title: z.string().min(3).max(150),
  body: z.string().min(3).max(5000),
  audience: z.enum(["all", "students", "trainers", "batch"]),
  batch_id: uuid.optional(),
  is_pinned: z.string().optional().transform((v) => v === "on"),
  expires_at: date.optional(),
  category: z.enum(["general", "batch", "holiday", "workshop", "seminar", "event", "exam", "fees"]).default("general"),
  /** Optional: publish later (academy time). Empty = publish now. */
  publish_date: date.optional(),
  publish_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
}).refine((v) => v.audience !== "batch" || v.batch_id, { message: "Choose a batch", path: ["batch_id"] })
  .refine((v) => !v.publish_time || v.publish_date, { message: "Choose the publish date", path: ["publish_date"] })
  .refine((v) => !v.expires_at || !v.publish_date || v.expires_at >= v.publish_date, { message: "Expiry must be after publishing", path: ["expires_at"] });

export const settingsSchema = z.object({
  academy_name: z.string().min(2).max(120),
  support_email: z.email().optional(),
  campus_latitude: z.coerce.number().min(-90).max(90).optional(),
  campus_longitude: z.coerce.number().min(-180).max(180).optional(),
  campus_radius_m: z.coerce.number().int().min(10).max(5000),
  max_gps_accuracy_m: z.coerce.number().int().min(5).max(5000),
  checkin_opens_before_min: z.coerce.number().int().min(0).max(240),
  present_until_min: z.coerce.number().int().min(0).max(240),
  late_until_min: z.coerce.number().int().min(1).max(480),
  late_attendance_weight: z.coerce.number().min(0).max(1),
  min_attendance_pct: z.coerce.number().min(0).max(100),
  min_on_time_assignments_pct: z.coerce.number().min(0).max(100),
  min_assignment_score_pct: z.coerce.number().min(0).max(100),
  late_submission_grace_days: z.coerce.number().int().min(0).max(60),
  late_within_grace_counts: z.string().optional().transform((v) => v === "on"),
  single_device_login: z.string().optional().transform((v) => v === "on"),
  required_mini_projects: z.coerce.number().int().min(0).max(20),
  min_capstone_score_pct: z.coerce.number().min(0).max(100),
  min_final_assessment_pct: z.coerce.number().min(0).max(100),
  weight_assignments: z.coerce.number().min(0).max(100),
  weight_projects: z.coerce.number().min(0).max(100),
  weight_final_assessment: z.coerce.number().min(0).max(100),
  grade_distinction_pct: z.coerce.number().min(0).max(100),
  grade_merit_pct: z.coerce.number().min(0).max(100),
  grade_pass_pct: z.coerce.number().min(0).max(100),
  certificate_signatory_name: z.string().min(2).max(120),
  certificate_signatory_title: z.string().min(2).max(120),
  // Points alerts (optional so the form still saves before the join-requests migration adds them)
  low_points_threshold: z.coerce.number().int().min(-1000).max(10000).optional(),
  points_goal: z.coerce.number().int().min(1).max(100000).optional(),
}).refine((v) => v.late_until_min > v.present_until_min, { message: "Must be greater than the 'present' window", path: ["late_until_min"] })
  .refine((v) => v.weight_assignments + v.weight_projects + v.weight_final_assessment === 100, { message: "Weights must add up to 100", path: ["weight_final_assessment"] })
  .refine((v) => v.grade_distinction_pct > v.grade_merit_pct && v.grade_merit_pct > v.grade_pass_pct, { message: "Distinction > Merit > Pass", path: ["grade_pass_pct"] });

// ---- Files ----
export const FILE_RULES = {
  maxBytes: 10 * 1024 * 1024,
  types: {
    "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/zip": "zip",
    "application/x-zip-compressed": "zip", "text/plain": "txt", "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  } as Record<string, string>,
};

export function validateFile(file: File | null | undefined, allowed?: string[]): string | null {
  if (!file || file.size === 0) return null;
  return validateFileMeta(file.size, file.type, allowed);
}

/** Same rules for a file described only by its size and type (e.g. one already in Storage). */
export function validateFileMeta(size: number, type: string, allowed?: string[]): string | null {
  if (size > FILE_RULES.maxBytes) return "File is larger than 10 MB";
  const ext = FILE_RULES.types[type];
  if (!ext || (allowed && !allowed.includes(ext))) return `This file type is not allowed${allowed ? ` (use ${allowed.join(", ")})` : ""}`;
  return null;
}

/** Storage path for a new upload in `folder` (the first folder is the owner, which Storage policies check). */
export function uploadPath(folder: string, fileName: string, type: string) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${folder}/${Date.now()}-${rand}-${safeFileName(fileName)}.${FILE_RULES.types[type]}`;
}

/** Marks a form field whose file the browser already uploaded to Storage: `uploaded:{"path","name"}`. */
export const UPLOADED_PREFIX = "uploaded:";

export function safeFileName(name: string) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 60) || "file";
  return base;
}

export const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });


// ---------- Leads (admission enquiries) ----------
export const LEAD_SOURCES = ["walk_in", "phone", "website", "referral", "social_media", "event", "other"] as const;
export const LEAD_STATUSES = ["new", "contacted", "follow_up", "visited", "converted", "lost"] as const;
export const LEAD_OPEN_STATUSES = ["new", "contacted", "follow_up", "visited"] as const;
export const LEAD_ACTIVITY_KINDS = ["note", "call", "email", "whatsapp", "visit"] as const;

export const leadSchema = z.object({
  id: z.guid().optional(),
  full_name: z.string().min(2, "Enter the full name").max(120),
  phone,
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()).optional(),
  city: z.string().max(80).optional(),
  course_id: z.guid().optional(),
  source: z.enum(LEAD_SOURCES),
  next_follow_up: date.optional(),
  notes: z.string().max(2000).optional(),
});

export const leadStatusSchema = z.object({
  id: z.guid(),
  status: z.enum(LEAD_OPEN_STATUSES).or(z.literal("lost")),
  next_follow_up: date.optional(),
  lost_reason: z.string().max(300).optional(),
}).refine((v) => v.status !== "lost" || (v.lost_reason?.length ?? 0) >= 3, { message: "Say why the lead was lost", path: ["lost_reason"] });

export const leadActivitySchema = z.object({
  lead_id: z.guid(),
  kind: z.enum(LEAD_ACTIVITY_KINDS),
  body: z.string().min(2, "Write a short note").max(2000),
});

// Student referrals. There is deliberately no amount / reward field: any reward is handled offline.
export const REFERRAL_STATUSES = ["new", "contacted", "joined", "not_interested"] as const;

export const referralSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9]{8}$/, "This referral link is not valid"),
  full_name: z.string().min(2, "Enter your full name").max(120),
  phone,
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()).optional(),
  city: z.string().max(80).optional(),
  course_id: z.guid().optional(),
  message: z.string().max(1000).optional(),
  // Honeypot: real people never see or fill this field.
  website: z.string().max(0).optional(),
});

export const referralUpdateSchema = z.object({
  id: z.guid(),
  status: z.enum(REFERRAL_STATUSES),
  admin_note: z.string().max(1000).optional(),
});

// ---- Join requests (/join) ----
export const JOIN_ROLES = ["student", "mentor", "admin"] as const;

/** Public form behind the shareable /join link. */
export const joinRequestSchema = z.object({
  full_name: z.string("Enter your full name").min(2, "Enter your full name").max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone,
  requested_role: z.enum(JOIN_ROLES).default("student"),
  course_id: z.guid().optional(),
  message: z.string().max(1000).optional(),
  // Honeypot: real people never see or fill this field.
  website: z.string().max(0).optional(),
});

const loginUsername = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._]{2,31}$/, "3 to 32 characters: small letters, numbers, dot or underscore; start with a letter or number");
const loginPassword = z.string().min(8, "Use at least 8 characters").max(72, "At most 72 characters").regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number");

/** Admin → Join requests → Approve: the admin picks the role, the batch (students) and the password. */
export const approveJoinSchema = z.object({
  id: z.guid(),
  role: z.enum(JOIN_ROLES, "Choose the access to give"),
  batch_id: z.preprocess((v) => (v === "" ? undefined : v), z.guid().optional()),
  username: z.preprocess((v) => (v === "" ? undefined : v), loginUsername.optional()),
  password: loginPassword,
  must_change: z.string().optional(),
  confirm_admin: z.string().optional(),
}).superRefine((v, ctx) => {
  if (v.role === "student" && !v.batch_id) ctx.addIssue({ code: "custom", path: ["batch_id"], message: "Choose the student's batch" });
  if (v.role === "admin" && v.confirm_admin !== "on") ctx.addIssue({ code: "custom", path: ["confirm_admin"], message: "Tick the box to confirm full admin access" });
});

export const rejectJoinSchema = z.object({ id: z.guid(), reason: z.string().max(500).optional() });
