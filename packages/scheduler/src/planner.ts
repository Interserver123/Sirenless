/**
 * Deterministic planner. Pure: same input → same output. No IO, no clock (today is an input).
 * Placement order: pinned → routine → deadline (EDF, least slack) → quota (spaced) → one-off.
 * Ties: neglected areas first, then higher area weight, then goal-linked, then id (stable).
 * Nothing is dropped silently: anything that doesn't fit goes to `overflow` with a reason.
 */
import { CAPACITY_BUFFER, dailyCapacity, spreadSessions, type FixedBlock } from './core'

export type PlanKind = 'routine' | 'deadline' | 'quota' | 'habit' | 'one_off'

export interface PlanTask {
  id: string
  title: string
  kind: PlanKind
  areaId: string
  estimateMinutes: number | null
  minSessionMinutes: number
  dueDate: string | null
  scheduledDate: string | null
  scheduledStart: string | null // HH:MM
  pinned: boolean
  goalLinked: boolean
  rescheduleCount: number
  /** quota tasks */
  quotaMinutesWeek: number | null
  sessionsPerWeek: number | null
  quotaDoneThisWeek: number
  quotaCarriedIn: number
}

export interface DayConfig {
  date: string // YYYY-MM-DD
  dayStart: number // minutes since midnight
  dayEnd: number
  fixed: FixedBlock[]
  /** hard cap from profile, already including any buffer the user wants; optional */
  maxMinutes?: number
  /** locked days are not re-planned; their tasks count as pinned */
  locked?: boolean
}

export interface Area {
  id: string
  weight: number
  /** last date with a completed focus session, null = never */
  lastActive: string | null
}

export interface PlanInput {
  today: string
  weekStart: string // date of the current week's first day (for quota spacing)
  days: DayConfig[]
  tasks: PlanTask[]
  areas: Area[]
}

export interface Placement {
  taskId: string
  date: string
  start: string // HH:MM
  minutes: number
  reason: 'pinned' | 'routine' | 'deadline' | 'quota' | 'one_off'
}

export interface Overflow {
  taskId: string
  minutes: number
  reason: 'no_capacity' | 'infeasible_deadline' | 'no_estimate'
}

export type FindingKind =
  | 'over_capacity'
  | 'infeasible_deadline'
  | 'orphan'
  | 'rescheduled'
  | 'idle_area'
  | 'quota_debt'
  | 'tree_gap'
export interface Finding {
  kind: FindingKind
  message: string
  taskId?: string
  areaId?: string
  date?: string
}

export interface PlanOutput {
  placements: Placement[]
  overflow: Overflow[]
  health: Finding[]
}

const DEFAULT_ESTIMATE = 60
const IDLE_DAYS = 14

// ───────── time helpers ─────────
export const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + (m || 0)
}
export const toHHMM = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number) as [number, number, number]
  const [y2, m2, d2] = b.split('-').map(Number) as [number, number, number]
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

// ───────── day state ─────────
interface DayState {
  cfg: DayConfig
  capacity: number
  used: number
  busy: FixedBlock[] // fixed blocks + placed items
}

function makeDay(cfg: DayConfig): DayState {
  let capacity = dailyCapacity(cfg.dayStart, cfg.dayEnd, cfg.fixed, CAPACITY_BUFFER)
  if (cfg.maxMinutes != null) capacity = Math.min(capacity, cfg.maxMinutes)
  return { cfg, capacity, used: 0, busy: cfg.fixed.map((b) => ({ ...b })) }
}

/** Earliest gap of `len` minutes inside the day window, not overlapping busy blocks. */
function findSlot(d: DayState, len: number, notBefore?: number): number | null {
  const blocks = [...d.busy].sort((a, b) => a.start - b.start)
  let cursor = Math.max(d.cfg.dayStart, notBefore ?? d.cfg.dayStart)
  for (const b of blocks) {
    if (b.end <= cursor) continue
    if (b.start - cursor >= len) return cursor
    cursor = Math.max(cursor, b.end)
  }
  return d.cfg.dayEnd - cursor >= len ? cursor : null
}

function occupy(d: DayState, start: number, len: number) {
  d.busy.push({ start, end: start + len })
  d.used += len
}

/** Try to place `len` minutes on day d within capacity. */
function tryPlace(d: DayState, len: number): number | null {
  if (d.cfg.locked) return null
  if (d.used + len > d.capacity) return null
  const s = findSlot(d, len)
  if (s == null) return null
  occupy(d, s, len)
  return s
}

// ───────── main ─────────
export function plan(input: PlanInput): PlanOutput {
  const days = [...input.days].sort((a, b) => a.date.localeCompare(b.date)).map(makeDay)
  const byDate = new Map(days.map((d) => [d.cfg.date, d]))
  const areaW = new Map(input.areas.map((a) => [a.id, a.weight]))
  const areaIdle = new Map(
    input.areas.map((a) => [a.id, a.lastActive == null ? Infinity : daysBetween(a.lastActive, input.today)]),
  )
  const placements: Placement[] = []
  const overflow: Overflow[] = []
  const health: Finding[] = []
  const horizonEnd = days.at(-1)?.cfg.date ?? input.today

  const est = (t: PlanTask) => t.estimateMinutes ?? DEFAULT_ESTIMATE
  const priority = (a: PlanTask, b: PlanTask) => {
    const ia = areaIdle.get(a.areaId) ?? 0
    const ib = areaIdle.get(b.areaId) ?? 0
    const na = ia >= IDLE_DAYS ? 1 : 0
    const nb = ib >= IDLE_DAYS ? 1 : 0
    if (na !== nb) return nb - na // neglected first
    const wa = areaW.get(a.areaId) ?? 0
    const wb = areaW.get(b.areaId) ?? 0
    if (wa !== wb) return wb - wa
    if (a.goalLinked !== b.goalLinked) return a.goalLinked ? -1 : 1
    return a.id.localeCompare(b.id)
  }

  const push = (t: PlanTask, d: DayState, start: number, minutes: number, reason: Placement['reason']) =>
    placements.push({ taskId: t.id, date: d.cfg.date, start: toHHMM(start), minutes, reason })

  // 1) pinned + tasks on locked days: keep exactly where they are (even if over capacity).
  //    Tasks scheduled beyond the horizon, or pinned outside it in the future, are out of scope.
  const rest: PlanTask[] = []
  for (const t of input.tasks) {
    const repeating = t.kind === 'quota' || t.kind === 'routine'
    if (!repeating && t.scheduledDate && t.scheduledDate > horizonEnd) continue
    if (!repeating && t.pinned && t.scheduledDate && t.scheduledDate >= input.today && !byDate.has(t.scheduledDate)) continue
    const d = t.scheduledDate ? byDate.get(t.scheduledDate) : undefined
    if (d && (t.pinned || d.cfg.locked) && !repeating) {
      const len = est(t)
      const wanted = t.scheduledStart ? toMin(t.scheduledStart) : null
      const start = wanted ?? findSlot(d, len) ?? d.cfg.dayStart
      occupy(d, start, len)
      push(t, d, start, len, 'pinned')
    } else {
      rest.push(t)
    }
  }

  // 2) routine: every non-locked day in the horizon
  for (const t of rest.filter((x) => x.kind === 'routine').sort(priority)) {
    for (const d of days) {
      const s = tryPlace(d, est(t))
      if (s != null) push(t, d, s, est(t), 'routine')
      else if (!d.cfg.locked) overflow.push({ taskId: t.id, minutes: est(t), reason: 'no_capacity' })
    }
  }

  // 3) deadline: earliest due first, then least slack; must land on or before due
  const deadlines = rest
    .filter((x) => x.kind === 'deadline')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || priority(a, b))
  for (const t of deadlines) {
    const len = est(t)
    let placed = false
    for (const d of days) {
      if (t.dueDate && d.cfg.date > t.dueDate) break
      const s = tryPlace(d, len)
      if (s != null) {
        push(t, d, s, len, 'deadline')
        placed = true
        break
      }
    }
    if (!placed) {
      const beyond = t.dueDate != null && t.dueDate <= horizonEnd
      overflow.push({ taskId: t.id, minutes: len, reason: beyond ? 'infeasible_deadline' : 'no_capacity' })
      if (beyond)
        health.push({ kind: 'infeasible_deadline', taskId: t.id, message: `"${t.title}" can't fit before its deadline (${t.dueDate}).` })
    }
  }

  // 4) quota: weekly need split into spaced sessions
  for (const t of rest.filter((x) => x.kind === 'quota').sort(priority)) {
    const need = Math.max(0, (t.quotaMinutesWeek ?? 0) + t.quotaCarriedIn - t.quotaDoneThisWeek)
    if (t.quotaCarriedIn > 0)
      health.push({ kind: 'quota_debt', taskId: t.id, message: `"${t.title}" carries ${t.quotaCarriedIn} min of debt from last week.` })
    if (need === 0) continue
    const sessionLen = Math.max(t.minSessionMinutes, 1)
    const count = Math.max(1, Math.min(t.sessionsPerWeek ?? Math.ceil(need / sessionLen), 7))
    const len = Math.max(sessionLen, Math.ceil(need / count))
    const preferred = spreadSessions(count).map((i) => addDaysIso(input.weekStart, i))
    const horizon = days.map((d) => d.cfg.date).filter((x) => x >= input.today)
    let remaining = need
    const usedDates: string[] = []
    const adjacent = (date: string) => usedDates.some((u) => Math.abs(daysBetween(u, date)) < 2)
    // pass 1: preferred spaced days · pass 2: any non-adjacent day · pass 3: any day
    const passes: ((date: string) => boolean)[] = [
      (date) => preferred.includes(date),
      (date) => !adjacent(date),
      () => true,
    ]
    for (const ok of passes) {
      for (const date of horizon) {
        if (remaining <= 0) break
        if (usedDates.includes(date) || !ok(date)) continue
        const d = byDate.get(date)!
        // shrink the session to what the day can hold, but never below the minimum session length
        const chunk = Math.min(len, Math.max(remaining, sessionLen), d.capacity - d.used)
        if (chunk < sessionLen) continue
        const s = tryPlace(d, chunk)
        if (s != null) {
          push(t, d, s, chunk, 'quota')
          usedDates.push(date)
          remaining -= chunk
        }
      }
    }
    if (remaining > 0) overflow.push({ taskId: t.id, minutes: remaining, reason: 'no_capacity' })
  }

  // 5) one-off (and habit-kind tasks): fill remaining capacity, earliest day first
  for (const t of rest.filter((x) => x.kind === 'one_off' || x.kind === 'habit').sort(priority)) {
    const len = est(t)
    const fromDate = t.scheduledDate && t.scheduledDate > input.today ? t.scheduledDate : input.today
    let placed = false
    for (const d of days) {
      if (d.cfg.date < fromDate) continue
      const s = tryPlace(d, len)
      if (s != null) {
        push(t, d, s, len, 'one_off')
        placed = true
        break
      }
    }
    if (!placed) overflow.push({ taskId: t.id, minutes: len, reason: t.estimateMinutes == null ? 'no_estimate' : 'no_capacity' })
  }

  // ───────── health ─────────
  for (const d of days) {
    if (d.used > d.capacity)
      health.push({ kind: 'over_capacity', date: d.cfg.date, message: `${d.cfg.date}: ${d.used} min planned vs ${d.capacity} min capacity.` })
  }
  for (const t of input.tasks) {
    if (!t.goalLinked && t.kind !== 'routine')
      health.push({ kind: 'orphan', taskId: t.id, message: `"${t.title}" isn't linked to any goal.` })
    if (t.rescheduleCount > 3)
      health.push({ kind: 'rescheduled', taskId: t.id, message: `"${t.title}" was rescheduled ${t.rescheduleCount}×. Break it down or drop it.` })
  }
  for (const a of input.areas) {
    const idle = areaIdle.get(a.id) ?? 0
    if (idle >= IDLE_DAYS)
      health.push({ kind: 'idle_area', areaId: a.id, message: `An area has had no focus work for ${idle === Infinity ? 'ever' : `${idle} days`}.` })
  }

  placements.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  return { placements, overflow, health }
}

export function addDaysIso(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

// ───────── goal tree consistency ─────────
export interface TreeGoal {
  id: string
  parentId: string | null
  title: string
}
export interface TreeKr {
  goalId: string
  unit: string
  start: number
  target: number
}

/** Children's targets (same unit) must add up to at least the parent's target. */
export function checkGoalTree(goals: TreeGoal[], krs: TreeKr[]): Finding[] {
  const out: Finding[] = []
  const krsBy = new Map<string, TreeKr[]>()
  for (const k of krs) krsBy.set(k.goalId, [...(krsBy.get(k.goalId) ?? []), k])
  for (const p of goals) {
    const children = goals.filter((g) => g.parentId === p.id)
    if (children.length === 0) continue
    for (const pk of krsBy.get(p.id) ?? []) {
      if (!pk.unit) continue
      const childSum = children
        .flatMap((c) => krsBy.get(c.id) ?? [])
        .filter((k) => k.unit === pk.unit)
        .reduce((s, k) => s + (k.target - k.start), 0)
      const need = pk.target - pk.start
      if (childSum < need)
        out.push({
          kind: 'tree_gap',
          message: `"${p.title}": sub-goals add up to ${childSum} ${pk.unit}, but the goal needs ${need}. The plan has a gap.`,
        })
    }
  }
  return out
}
