import { z } from "zod";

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

export const PROPOSAL_SCHEMAS = {
  award_points: awardPointsInput,
  mark_attendance: markAttendanceInput,
  announcement: announcementInput,
  admit_student: admitStudentInput,
} as const;

export type ProposalKind = keyof typeof PROPOSAL_SCHEMAS;
export const PROPOSAL_KINDS = Object.keys(PROPOSAL_SCHEMAS) as ProposalKind[];

export const PROPOSAL_TITLES: Record<ProposalKind, string> = {
  award_points: "Award bonus points",
  mark_attendance: "Save attendance",
  announcement: "Publish announcement",
  admit_student: "Admit new student",
};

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
