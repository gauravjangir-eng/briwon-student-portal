import type { TodaySession } from "@/app/(portal)/student/today-attendance";

/** Set when a student signs in; the attendance punch popup shows until they press "Continue to Dashboard". */
export const PUNCH_PROMPT_COOKIE = "briwon_punch_prompt";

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
