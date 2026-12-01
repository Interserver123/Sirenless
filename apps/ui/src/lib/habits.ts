/** Pure habit maths (tested). Dates are local YYYY-MM-DD strings. */
import { addDays } from './dates'

export type LogStatus = 'done' | 'minimal' | 'missed' | 'relapse'
export interface Log {
  log_date: string
  status: LogStatus
}

const showedUp = (s: LogStatus | undefined) => s === 'done' || s === 'minimal'

/**
 * Never miss twice: consecutive missed days ending yesterday (today is still open unless logged "missed").
 * Only meaningful for daily habits; others return 0.
 */
export function consecutiveMisses(logs: Log[], today: string, targetPerWeek: number, createdOn: string): number {
  if (targetPerWeek < 7) return 0
  const by = new Map(logs.map((l) => [l.log_date, l.status]))
  let n = by.get(today) === 'missed' ? 1 : 0
  for (let d = addDays(today, -1); d >= createdOn; d = addDays(d, -1)) {
    if (showedUp(by.get(d))) break
    n++
    if (n > 60) break
  }
  return n
}

/** Each time you show up (even the two-minute version) is a vote for who you're becoming. */
export function identityVotes(logs: Log[]): number {
  return logs.filter((l) => showedUp(l.status)).length
}

/** Break habits: whole days since the last relapse (or since the habit was created). */
export function cleanStreak(logs: Log[], today: string, createdOn: string): number {
  const last = logs.filter((l) => l.status === 'relapse').map((l) => l.log_date).sort().at(-1)
  const from = last ?? addDays(createdOn, -1)
  const [y1, m1, d1] = from.split('-').map(Number) as [number, number, number]
  const [y2, m2, d2] = today.split('-').map(Number) as [number, number, number]
  return Math.max(0, Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000))
}

/** Last n days (oldest first) with the logged status, for the strip. */
export function strip(logs: Log[], today: string, n = 7): { date: string; status: LogStatus | null }[] {
  const by = new Map(logs.map((l) => [l.log_date, l.status]))
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - (n - 1))
    return { date, status: by.get(date) ?? null }
  })
}

/** Share of the weekly target hit over the last 7 days (0..1). */
export function weekAdherence(logs: Log[], today: string, targetPerWeek: number): number {
  const s = strip(logs, today, 7)
  const score = s.reduce((acc, d) => acc + (d.status === 'done' ? 1 : d.status === 'minimal' ? 0.5 : 0), 0)
  return Math.min(1, score / Math.max(1, targetPerWeek))
}
