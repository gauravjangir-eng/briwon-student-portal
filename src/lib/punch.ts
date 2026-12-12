import type { TodaySession } from "@/app/(portal)/student/today-attendance";

/** Set when a student signs in; the attendance punch popup shows until they press "Continue to Dashboard". */
export const PUNCH_PROMPT_COOKIE = "briwon_punch_prompt";

/**
 * The class whose popup the student closed with "Continue to Dashboard" without punching in.
 * The popup does not open by itself again for that class; it does for the next one.
 */
export const PUNCH_SKIP_COOKIE = "briwon_punch_skip";

/**
 * Whenever a student opens the portal (even if they stayed signed in from an earlier day) and a class
 * is open for check-in that they have not punched in to yet, the popup opens by itself.
 * Not again for a class they already closed the popup for.
 */
export function shouldAutoPrompt(sessions: TodaySession[], skippedSessionId: string | null | undefined): boolean {
  const view = punchViewFor(sessions);
  return view.kind === "punch" && view.session.id !== skippedSessionId;
}

export type PunchView =
  /** Check-in is open for this class and the student has not punched in yet */
  | { kind: "punch"; session: TodaySession }
  /** Attendance for this class is already saved */
  | { kind: "marked"; session: TodaySession; status: string; check_in_at: string | null }
  /** No class is open for check-in right now (maybe one later today) */
  | { kind: "none"; next: TodaySession | null }
  /** Today's class is over and was not marked */
  | { kind: "closed"; session: TodaySession };

/**
 * What the punch popup should show, from today's classes. Only a class whose check-in window is open
 * (decided on the server from the server clock) ever gets a PUNCH IN button; the database checks again.
 */
export function punchViewFor(sessions: TodaySession[]): PunchView {
  const live = sessions.filter((s) => s.window !== "cancelled");
  const open = live.filter((s) => s.window === "open");
  const openUnmarked = open.find((s) => !s.mine);
  if (openUnmarked) return { kind: "punch", session: openUnmarked };
  const marked = open.find((s) => s.mine) ?? [...live].reverse().find((s) => s.mine && s.window !== "upcoming");
  if (marked?.mine) return { kind: "marked", session: marked, status: marked.mine.status, check_in_at: marked.mine.check_in_at };
  const upcoming = live.find((s) => s.window === "upcoming") ?? null;
  if (upcoming) return { kind: "none", next: upcoming };
  const ended = [...live].reverse().find((s) => s.window === "ended" && !s.mine);
  if (ended) return { kind: "closed", session: ended };
  return { kind: "none", next: null };
}
