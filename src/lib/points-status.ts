/**
 * Points bar on the student dashboard. Pure (no server imports) so it is unit-tested.
 * low: balance below the academy's "low points" mark (Admin → Settings → Points alerts).
 */
export type PointsStatus = { pct: number; low: boolean; tone: "green" | "brand" | "amber" | "red"; message: string };

export function pointsStatus(balance: number, threshold = 10, goal = 100): PointsStatus {
  const g = Math.max(1, goal);
  const pct = Math.max(0, Math.min(100, Math.round((balance / g) * 100)));
  if (balance < threshold) {
    const need = threshold - balance;
    return {
      pct, low: true, tone: balance < 0 ? "red" : "amber",
      message: `Your points are low. You need ${need} more to reach ${threshold}. Attend every class on time and submit work before the deadline. Mehnat badhao!`,
    };
  }
  if (balance >= g) return { pct: 100, low: false, tone: "green", message: "Goal reached. Great work, keep it going!" };
  return { pct, low: false, tone: "brand", message: `${g - balance} more to reach your goal of ${g}.` };
}

/** Course progress from class sessions held so far; falls back to 0 when nothing is scheduled. */
export function courseProgress(done: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}
