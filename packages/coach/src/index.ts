/**
 * @sirenless/coach — zero-AI nudges built from templates + data.
 * Tone: strict, direct, data-driven. No excuses accepted. Never offers to unlock blocks.
 * Phase 0: core templates. Phase 5 adds the full set.
 */

export type NudgeLevel = 'info' | 'warn' | 'alert';

export interface Nudge {
  level: NudgeLevel;
  text: string;
}

/** Atomic Habits "never miss twice". */
export function neverMissTwice(habit: string, consecutiveMisses: number): Nudge | null {
  if (consecutiveMisses <= 0) return null;
  if (consecutiveMisses === 1) {
    return { level: 'warn', text: `Missed "${habit}" yesterday. One miss is an accident. Do the two-minute version today.` };
  }
  return {
    level: 'alert',
    text: `"${habit}" missed ${consecutiveMisses} days in a row. Two misses is the start of a new habit. Do it now, even the two-minute version.`,
  };
}

/** Cost framing for distraction time. */
export function costFraming(distractedMinutes: number, unitName: string, minutesPerUnit: number): Nudge | null {
  if (distractedMinutes <= 0 || minutesPerUnit <= 0) return null;
  const units = Math.round((distractedMinutes / minutesPerUnit) * 10) / 10;
  return { level: 'warn', text: `${distractedMinutes} min distracted today = ${units} ${unitName} not done.` };
}
