import { z } from "zod";

// In the browser, stop Zod from testing `new Function()` (its speed-up). Our Content-Security-Policy
// blocks eval, so the test only logs a CSP error in the console; plain mode is just as correct.
if (typeof window !== "undefined") z.config({ jitless: true });

/**
 * Changes Briwon AI can prepare. The AI never saves anything: it proposes one of these, the admin
 * sees a confirmation card, and only "Confirm & save" runs the matching portal action
 * (src/lib/actions/assistant.ts), which checks the admin role and validates again.
 * Shared by the server (route + action) and the chat panel, so it holds no secrets.
 */

const guid = z.guid("Choose a valid record");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");
const phone = z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, "Enter a valid phone number");

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;

export const awardPointsInput = z.object({
  student_id: guid,
  points: z.coerce.number().int("Whole points only").min(1).max(100),
  reason: z.string().trim().min(5, "Give a reason (5+ characters)").max(500),
});

export const markAttendanceInput = z.object({
  session_id: guid,
  entries: z.array(z.object({ student_id: guid, status: z.enum(ATTENDANCE_STATUSES) })).min(1).max(300),
  reason: z.string().trim().max(500).optional(),
});

export const announcementInput = z.object({
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(3).max(5000),
  audience: z.enum(["all", "students", "trainers", "batch"]),
  batch_id: guid.optional(),
  is_pinned: z.boolean().default(false),
}).refine((v) => v.audience !== "batch" || v.batch_id, { message: "Choose a batch", path: ["batch_id"] });

export const admitStudentInput = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.email("Enter a valid email").transform((v) => v.toLowerCase()),
  phone,
  course_id: guid,
  batch_id: guid,
  admission_date: date,
  emergency_contact_name: z.string().trim().min(2).max(120),
  emergency_contact_phone: phone,
  fee_amount: z.coerce.number().min(0).max(10_000_000).optional(),
  date_of_birth: date.optional(),
  address: z.string().trim().max(500).optional(),
  send_invite: z.boolean().default(true),
});

export const PAYMENT_METHODS = ["cash", "upi", "bank_transfer", "card_pos", "cheque", "other"] as const;

export const recordPaymentInput = z.object({
  fee_id: guid,
  amount: z.coerce.number().positive("Enter an amount above 0").max(10_000_000, "The amount is too large"),
  paid_on: date,
  method: z.enum(PAYMENT_METHODS),
  reference_number: z.string().trim().max(80).regex(/^[A-Za-z0-9\-/ ]*$/, "Letters, numbers, dashes and slashes only").optional(),
  notes: z.string().trim().max(500).optional(),
});

export const reviewLeaveInput = z.object({
  ids: z.array(guid).min(1).max(100),
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(500).optional(),
});

export const requestLeaveInput = z.object({
  start_date: date,
  end_date: date,
  reason: z.string().trim().min(5, "Give a reason (5+ characters)").max(1000),
}).refine((v) => v.end_date >= v.start_date, { message: "End date must be on or after the start date", path: ["end_date"] });

/** Student PUNCH IN from the chat. Runs in the browser (it may need the location), then the same check-in as the dashboard. */
export const punchInInput = z.object({
  session_id: guid,
  needs_location: z.boolean(),
});

export const PROPOSAL_SCHEMAS = {
  award_points: awardPointsInput,
  mark_attendance: markAttendanceInput,
  announcement: announcementInput,
  admit_student: admitStudentInput,
  record_payment: recordPaymentInput,
  review_leave: reviewLeaveInput,
  request_leave: requestLeaveInput,
  punch_in: punchInInput,
} as const;

export type ProposalKind = keyof typeof PROPOSAL_SCHEMAS;
export const PROPOSAL_KINDS = Object.keys(PROPOSAL_SCHEMAS) as ProposalKind[];

export const PROPOSAL_TITLES: Record<ProposalKind, string> = {
  award_points: "Award bonus points",
  mark_attendance: "Save attendance",
  announcement: "Publish announcement",
  admit_student: "Admit new student",
  record_payment: "Record fee payment",
  review_leave: "Review leave requests",
  request_leave: "Apply for leave",
  punch_in: "PUNCH IN",
};

/**
 * Who may run each kind. The server action behind each one checks the role again, and Row Level
 * Security decides which records it can touch (a mentor only their own batches).
 */
export const PROPOSAL_ROLES: Record<ProposalKind, readonly ("admin" | "trainer" | "student")[]> = {
  award_points: ["admin", "trainer"],
  mark_attendance: ["admin", "trainer"],
  announcement: ["admin", "trainer"],
  admit_student: ["admin"],
  record_payment: ["admin"],
  review_leave: ["admin", "trainer"],
  request_leave: ["student"],
  punch_in: ["student"],
};

/** "Confirm & save" for most cards, the action's own word for the rest. */
export function confirmLabel(kind: ProposalKind) {
  return kind === "punch_in" ? "PUNCH IN" : kind === "request_leave" ? "Send request" : "Confirm & save";
}

/** What the chat panel receives: the validated input plus readable rows for the confirmation card. */
export type Proposal = {
  kind: ProposalKind;
  title: string;
  input: Record<string, unknown>;
  rows: { label: string; value: string }[];
  /** One-time key, so a double-click on Confirm saves once (points use it as their idempotency key). */
  key: string;
};

export function isProposalKind(v: unknown): v is ProposalKind {
  return typeof v === "string" && (PROPOSAL_KINDS as string[]).includes(v);
}

/** Validates a proposal's input for its kind. Returns readable field errors on failure. */
export function parseProposal(kind: ProposalKind, input: unknown) {
  const res = PROPOSAL_SCHEMAS[kind].safeParse(input);
  if (res.success) return { ok: true as const, data: res.data as Record<string, unknown> };
  return { ok: false as const, error: res.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") };
}

/** Text that stands for an action card when the chat history goes back to the model. */
export function proposalNote(p: Pick<Proposal, "title">, state: string, result?: string) {
  return `[Action card: ${p.title} — ${state}${result ? `: ${result}` : ""}]`;
}
