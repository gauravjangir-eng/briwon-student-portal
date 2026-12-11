/** Exam countdown, kept free of zod so the exam page in the browser stays small. */

/** Seconds left until the deadline, corrected for the difference between this device's clock and the server's. */
export function secondsLeft(deadlineIso: string, serverNowIso: string, loadedAtMs: number, nowMs: number) {
  const skew = new Date(serverNowIso).getTime() - loadedAtMs;
  return Math.max(0, Math.floor((new Date(deadlineIso).getTime() - (nowMs + skew)) / 1000));
}
