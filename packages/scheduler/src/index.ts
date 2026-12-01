/**
 * @sirenless/scheduler — deterministic planning engine (pure functions, no IO).
 * Phase 0: capacity + session spacing primitives. Phase 2 adds the full planner.
 * See docs/01-system-design.md §5.
 */

export type TaskKind = 'routine' | 'deadline' | 'quota' | 'habit' | 'one_off';

export interface FixedBlock {
  /** minutes since midnight */
  start: number;
  end: number;
}

/** Default safety buffer: plan only 80% of free time. */
export const CAPACITY_BUFFER = 0.8;

/**
 * Plannable focus minutes for a day.
 * free = (dayEnd - dayStart) - overlap(fixed blocks within the day), then × buffer, floored.
 */
export function dailyCapacity(
  dayStart: number,
  dayEnd: number,
  fixed: FixedBlock[],
  buffer: number = CAPACITY_BUFFER,
): number {
  if (dayEnd <= dayStart) return 0;
  const clipped = fixed
    .map((b) => ({ start: Math.max(b.start, dayStart), end: Math.min(b.end, dayEnd) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);
  // merge overlaps so double-booked blocks aren't subtracted twice
  let busy = 0;
  let cur: FixedBlock | undefined;
  for (const b of clipped) {
    if (!cur || b.start > cur.end) {
      if (cur) busy += cur.end - cur.start;
      cur = { ...b };
    } else {
      cur.end = Math.max(cur.end, b.end);
    }
  }
  if (cur) busy += cur.end - cur.start;
  return Math.floor((dayEnd - dayStart - busy) * buffer);
}

/**
 * Spread N quota sessions across a 7-day week on non-adjacent days where possible
 * (spaced practice). Returns day indexes 0..6 (0 = week start), ascending.
 */
export function spreadSessions(sessionsPerWeek: number): number[] {
  const n = Math.max(0, Math.min(7, Math.floor(sessionsPerWeek)));
  if (n === 0) return [];
  if (n >= 4) {
    // can't keep every gap ≥ 2 days with 4+ sessions; distribute evenly
    return Array.from({ length: n }, (_, i) => Math.floor((i * 7) / n));
  }
  const step = Math.floor(7 / n); // n=1→7, n=2→3, n=3→2 → all gaps ≥ 2
  return Array.from({ length: n }, (_, i) => i * step);
}

/** Minutes per day needed to finish `remainingMinutes` by a deadline `daysLeft` away. */
export function requiredDailyMinutes(remainingMinutes: number, daysLeft: number): number {
  if (remainingMinutes <= 0) return 0;
  if (daysLeft <= 0) return Infinity;
  return Math.ceil(remainingMinutes / daysLeft);
}
