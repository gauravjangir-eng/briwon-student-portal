import { z } from "zod";

/** Validation for the advanced ERP modules (timetable, helpdesk, notices, events). Pure: unit tested. */

const date = z.string("Enter a valid date").regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");
const time = z.string("Enter a valid time").regex(/^\d{2}:\d{2}$/, "Enter a valid time");
const uuid = z.guid("Select a value");
const httpsUrl = z.url("Enter a full link starting with https://").refine((v) => /^https:\/\//i.test(v), "Link must start with https://");

// ---------- B. Timetable ----------
export const holidaySchema = z.object({
  holiday_date: date,
  name: z.string().min(2, "Enter a name").max(120),
  batch_id: uuid.optional(),
  notes: z.string().max(1000).optional(),
});

export const availabilitySchema = z.object({
  trainer_id: uuid,
  weekday: z.coerce.number().int().min(0).max(6),
  start_time: time,
  end_time: time,
  note: z.string().max(200).optional(),
}).refine((v) => v.end_time > v.start_time, { message: "End time must be after start time", path: ["end_time"] });

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

// ---------- D. Helpdesk ----------
export const TICKET_CATEGORIES = ["academic", "technical", "attendance", "fees", "account", "other"] as const;
export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const TICKET_STATUSES = ["open", "in_progress", "waiting_on_requester", "resolved", "closed"] as const;
export const TICKET_STATUS_LABELS: Record<(typeof TICKET_STATUSES)[number], string> = {
  open: "Open", in_progress: "In progress", waiting_on_requester: "Waiting for your reply", resolved: "Resolved", closed: "Closed",
};

export const ticketSchema = z.object({
  category: z.enum(TICKET_CATEGORIES, "Choose a category"),
  priority: z.enum(TICKET_PRIORITIES).default("normal"),
  subject: z.string().min(5, "At least 5 characters").max(150),
  description: z.string().min(10, "Describe the problem (at least 10 characters)").max(5000),
});

export const ticketReplySchema = z.object({
  ticket_id: uuid,
  body: z.string().min(1, "Write a reply").max(5000),
  is_internal: z.string().optional().transform((v) => v === "on"),
});

export const ticketUpdateSchema = z.object({
  ticket_id: uuid,
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assigned_to: z.union([uuid, z.literal("none")]).optional(),
  resolution_note: z.string().max(2000).optional(),
}).refine((v) => v.status !== "resolved" || (v.resolution_note?.trim().length ?? 0) >= 5,
  { message: "Add a resolution note (at least 5 characters)", path: ["resolution_note"] });

// ---------- K. Notices and events ----------
export const NOTICE_CATEGORIES = ["general", "batch", "holiday", "workshop", "seminar", "event", "exam", "fees"] as const;

export const EVENT_KINDS = ["workshop", "seminar", "event", "holiday"] as const;
export const eventSchema = z.object({
  id: uuid.optional(),
  title: z.string().min(3).max(150),
  description: z.string().max(5000).optional(),
  kind: z.enum(EVENT_KINDS),
  date,
  start_time: time,
  end_time: time,
  location: z.string().max(200).optional(),
  meeting_url: httpsUrl.optional(),
  batch_id: uuid.optional(),
  registration_required: z.string().optional().transform((v) => v === "on"),
  capacity: z.coerce.number().int().min(1).max(5000).optional(),
  registration_deadline: date.optional(),
  publish: z.string().optional().transform((v) => v === "on"),
}).refine((v) => v.end_time > v.start_time, { message: "End time must be after start time", path: ["end_time"] })
  .refine((v) => !v.registration_deadline || v.registration_deadline <= v.date, { message: "Deadline must be on or before the event day", path: ["registration_deadline"] });

/** "2026-12-10" + "10:30" → whether the moment is in the future (academy time, IST). */
export function isFutureAcademyTime(day: string, hhmm: string, now = new Date()) {
  return new Date(`${day}T${hhmm}:00+05:30`).getTime() > now.getTime();
}

// ---------- Calendar helpers ----------
/** Monday-first grid of 6 weeks (42 days, YYYY-MM-DD) covering the month of `month` ("YYYY-MM"). */
export function monthGrid(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(y, m - 1, 1 - offset));
  return Array.from({ length: 42 }, (_, i) => new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Academy-local calendar day (YYYY-MM-DD) of an ISO timestamp. */
export function academyDay(iso: string) {
  return new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
