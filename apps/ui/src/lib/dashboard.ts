/** Pure dashboard maths (tested). Dates are local YYYY-MM-DD. */
import { addDays } from './dates'

const dayMs = 86_400_000
const toUtc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / dayMs)

/** Completed focus minutes per local day for the last `n` days (oldest first). */
export function dailyMinutes(sessions: { started_at: string; actual_minutes: number; status: string }[], today: string, n = 7) {
  const by = new Map<string, number>()
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    const d = new Date(s.started_at)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    by.set(key, (by.get(key) ?? 0) + s.actual_minutes)
  }
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - (n - 1))
    return { date, minutes: by.get(date) ?? 0 }
  })
}

/** Watch streak: consecutive days with ≥ minMinutes of completed focus, ending today (or yesterday if today is still empty). */
export function watchStreak(days: { date: string; minutes: number }[], minMinutes = 25): number {
  const arr = [...days]
  if (arr.length && arr[arr.length - 1]!.minutes < minMinutes) arr.pop() // today not done yet doesn't break it
  let n = 0
  for (let i = arr.length - 1; i >= 0 && arr[i]!.minutes >= minMinutes; i--) n++
  return n
}

/**
 * Linear ETA: at the current average speed since the goal started, when does it finish?
 * Returns null if nothing is done yet (no speed to extrapolate) or the goal hasn't started.
 */
export function goalEta(start: string, end: string, progress: number, today: string): { finish: string; lateDays: number } | null {
  const elapsed = daysBetween(start, today)
  if (elapsed <= 0 || progress <= 0) return null
  if (progress >= 1) return { finish: today, lateDays: 0 }
  const totalDays = Math.ceil(elapsed / progress)
  const finish = addDays(start, totalDays)
  return { finish, lateDays: daysBetween(end, finish) }
}

/** Points of a polygon for a radial "sail" chart; values 0..100, first spoke at 12 o'clock. */
export function radarPoints(values: number[], cx: number, cy: number, r: number): string {
  const n = values.length
  return values
    .map((v, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n
      const rr = (Math.max(0, Math.min(100, v)) / 100) * r
      return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`
    })
    .join(' ')
}

export function greeting(hour: number): string {
  if (hour < 5) return 'Late watch'
  if (hour < 12) return 'Morning watch'
  if (hour < 17) return 'Afternoon watch'
  if (hour < 21) return 'Evening watch'
  return 'Night watch'
}
