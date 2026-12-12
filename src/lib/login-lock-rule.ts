/** Wrong passwords in a row (within the window) before the account is paused. */
export const LOCK_AFTER_FAILURES = 5;
/** How long the pause lasts, counted from the latest wrong password. */
export const LOCK_MINUTES = 15;

export const LOCKED_MESSAGE = `Too many wrong passwords for this account. For safety, sign-in is paused for ${LOCK_MINUTES} minutes. Use "Forgot password" or ask the academy office to reset it.`;

/**
 * Events of the last LOCK_MINUTES, newest first. Locked when the newest LOCK_AFTER_FAILURES are all
 * failures, i.e. no successful sign-in or password change in between.
 */
export function isLocked(events: { event_type: string }[]): boolean {
  let failures = 0;
  for (const e of events) {
    if (e.event_type !== "login_failed") break;
    failures += 1;
  }
  return failures >= LOCK_AFTER_FAILURES;
}
