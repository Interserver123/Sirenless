import { describe, expect, it } from 'vitest'
import { addDaysIso, checkGoalTree, daysBetween, plan, toHHMM, toMin, type DayConfig, type PlanInput, type PlanTask } from './planner'

const H = (h: number) => h * 60
const TODAY = '2026-12-07' // a Monday

function days(n: number, opts: Partial<DayConfig> = {}): DayConfig[] {
  return Array.from({ length: n }, (_, i) => ({
    date: addDaysIso(TODAY, i), dayStart: H(8), dayEnd: H(22), fixed: [], ...opts,
  }))
}

let seq = 0
function task(p: Partial<PlanTask> = {}): PlanTask {
  seq++
  return {
    id: p.id ?? `t${String(seq).padStart(3, '0')}`, title: p.title ?? `task ${seq}`, kind: 'one_off', areaId: 'A',
    estimateMinutes: 60, minSessionMinutes: 60, dueDate: null, scheduledDate: null, scheduledStart: null,
    pinned: false, goalLinked: true, rescheduleCount: 0, quotaMinutesWeek: null, sessionsPerWeek: null,
    quotaDoneThisWeek: 0, quotaCarriedIn: 0, ...p,
  }
}

function input(p: Partial<PlanInput> = {}): PlanInput {
  return {
    today: TODAY, weekStart: TODAY, days: days(7),
    areas: [{ id: 'A', weight: 0.5, lastActive: TODAY }, { id: 'B', weight: 0.3, lastActive: TODAY }],
    tasks: [], ...p,
  }
}

const minutesOn = (out: ReturnType<typeof plan>, date: string) =>
  out.placements.filter((p) => p.date === date).reduce((s, p) => s + p.minutes, 0)

describe('helpers', () => {
  it('converts times', () => {
    expect(toMin('09:30')).toBe(570)
    expect(toHHMM(570)).toBe('09:30')
  })
  it('counts days across months', () => {
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2)
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('plan: basics', () => {
  it('is deterministic', () => {
    const inp = input({ tasks: [task({ id: 'x' }), task({ id: 'y', kind: 'deadline', dueDate: addDaysIso(TODAY, 2) })] })
    expect(plan(inp)).toEqual(plan(structuredClone(inp)))
  })

  it('empty input gives empty plan', () => {
    const out = plan(input())
    expect(out.placements).toEqual([])
    expect(out.overflow).toEqual([])
  })

  it('never exceeds daily capacity for non-pinned work', () => {
    const tasks = Array.from({ length: 30 }, () => task({ estimateMinutes: 90 }))
    const out = plan(input({ tasks }))
    const cap = Math.floor(H(14) * 0.8)
    for (const d of days(7)) expect(minutesOn(out, d.date)).toBeLessThanOrEqual(cap)
  })

  it('reports everything that did not fit (nothing silently dropped)', () => {
    const tasks = Array.from({ length: 30 }, () => task({ estimateMinutes: 90 }))
    const out = plan(input({ tasks }))
    const placedIds = new Set(out.placements.map((p) => p.taskId))
    const overflowIds = new Set(out.overflow.map((o) => o.taskId))
    for (const t of tasks) expect(placedIds.has(t.id) || overflowIds.has(t.id)).toBe(true)
  })

  it('zero-capacity day gets nothing', () => {
    const d = days(1, { dayStart: H(8), dayEnd: H(9), fixed: [{ start: H(8), end: H(9) }] })
    const out = plan(input({ days: d, tasks: [task()] }))
    expect(out.placements).toHaveLength(0)
    expect(out.overflow[0]?.reason).toBe('no_capacity')
  })

  it('respects maxMinutes from the profile', () => {
    const d = days(1, { maxMinutes: 90 })
    const out = plan(input({ days: d, tasks: [task({ estimateMinutes: 60 }), task({ estimateMinutes: 60 })] }))
    expect(minutesOn(out, TODAY)).toBe(60)
    expect(out.overflow).toHaveLength(1)
  })

  it('does not overlap fixed blocks (classes)', () => {
    const d = days(1, { fixed: [{ start: H(9), end: H(13) }] })
    const out = plan(input({ days: d, tasks: [task({ estimateMinutes: 120 })] }))
    const p = out.placements[0]!
    const s = toMin(p.start)
    expect(s + p.minutes <= H(9) || s >= H(13)).toBe(true)
  })

  it('places items without overlapping each other', () => {
    const out = plan(input({ days: days(1), tasks: [task(), task(), task()] }))
    const spans = out.placements.map((p) => [toMin(p.start), toMin(p.start) + p.minutes] as const).sort((a, b) => a[0] - b[0])
    for (let i = 1; i < spans.length; i++) expect(spans[i]![0]).toBeGreaterThanOrEqual(spans[i - 1]![1])
  })

  it('uses a default estimate when missing', () => {
    const out = plan(input({ tasks: [task({ estimateMinutes: null })] }))
    expect(out.placements[0]?.minutes).toBe(60)
  })
})

describe('plan: pinned and locked', () => {
  it('keeps pinned tasks exactly where the user put them', () => {
    const t = task({ pinned: true, scheduledDate: addDaysIso(TODAY, 2), scheduledStart: '15:00' })
    const out = plan(input({ tasks: [t] }))
    expect(out.placements).toContainEqual(expect.objectContaining({ taskId: t.id, date: addDaysIso(TODAY, 2), start: '15:00', reason: 'pinned' }))
  })

  it('flags over-capacity when pinned work exceeds capacity', () => {
    const tasks = Array.from({ length: 4 }, (_, i) => task({ pinned: true, scheduledDate: TODAY, scheduledStart: toHHMM(H(8) + i * 200), estimateMinutes: 200 }))
    const out = plan(input({ tasks }))
    expect(out.health.some((f) => f.kind === 'over_capacity' && f.date === TODAY)).toBe(true)
  })

  it('does not add new work to a locked day', () => {
    const d = days(2)
    d[0]!.locked = true
    const out = plan(input({ days: d, tasks: [task()] }))
    expect(out.placements[0]?.date).toBe(addDaysIso(TODAY, 1))
  })

  it('treats tasks on a locked day as pinned', () => {
    const d = days(2)
    d[0]!.locked = true
    const t = task({ scheduledDate: TODAY, scheduledStart: '10:00' })
    const out = plan(input({ days: d, tasks: [t] }))
    expect(out.placements).toContainEqual(expect.objectContaining({ taskId: t.id, date: TODAY, reason: 'pinned' }))
  })

  it('ignores tasks scheduled beyond the horizon', () => {
    const out = plan(input({ days: days(2), tasks: [task({ scheduledDate: addDaysIso(TODAY, 10) })] }))
    expect(out.placements).toEqual([])
    expect(out.overflow).toEqual([])
  })
})

describe('plan: deadlines', () => {
  it('places a deadline task on or before its due date', () => {
    const due = addDaysIso(TODAY, 3)
    const out = plan(input({ tasks: [task({ kind: 'deadline', dueDate: due })] }))
    expect(out.placements[0]!.date <= due).toBe(true)
  })

  it('earliest deadline gets the earliest slot', () => {
    const d = days(3, { maxMinutes: 60 })
    const late = task({ id: 'late', kind: 'deadline', dueDate: addDaysIso(TODAY, 2) })
    const soon = task({ id: 'soon', kind: 'deadline', dueDate: TODAY })
    const out = plan(input({ days: d, tasks: [late, soon] }))
    expect(out.placements.find((p) => p.taskId === 'soon')?.date).toBe(TODAY)
    expect(out.placements.find((p) => p.taskId === 'late')?.date).toBe(addDaysIso(TODAY, 1))
  })

  it('reports an infeasible deadline instead of placing it late', () => {
    const d = days(3, { maxMinutes: 60 })
    const t = task({ kind: 'deadline', dueDate: TODAY, estimateMinutes: 120 })
    const out = plan(input({ days: d, tasks: [t] }))
    expect(out.placements.find((p) => p.taskId === t.id)).toBeUndefined()
    expect(out.overflow[0]).toMatchObject({ taskId: t.id, reason: 'infeasible_deadline' })
    expect(out.health.some((f) => f.kind === 'infeasible_deadline')).toBe(true)
  })

  it('deadlines win over one-off tasks for scarce capacity', () => {
    const d = days(1, { maxMinutes: 60 })
    const out = plan(input({ days: d, tasks: [task({ id: 'a-oneoff' }), task({ id: 'z-deadline', kind: 'deadline', dueDate: TODAY })] }))
    expect(out.placements.map((p) => p.taskId)).toEqual(['z-deadline'])
  })

  it('overdue deadline is reported, not silently dropped', () => {
    const t = task({ kind: 'deadline', dueDate: addDaysIso(TODAY, -1) })
    const out = plan(input({ tasks: [t] }))
    expect(out.overflow.some((o) => o.taskId === t.id)).toBe(true)
  })
})

describe('plan: quota (long-horizon)', () => {
  it('splits the weekly quota into spaced sessions', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 180, sessionsPerWeek: 3, minSessionMinutes: 60 })
    const out = plan(input({ tasks: [t] }))
    const dates = out.placements.filter((p) => p.taskId === t.id).map((p) => p.date)
    expect(dates).toHaveLength(3)
    for (let i = 1; i < dates.length; i++) expect(daysBetween(dates[i - 1]!, dates[i]!)).toBeGreaterThanOrEqual(2)
  })

  it('respects the minimum session length', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 120, sessionsPerWeek: 4, minSessionMinutes: 60 })
    const out = plan(input({ tasks: [t] }))
    for (const p of out.placements) expect(p.minutes).toBeGreaterThanOrEqual(60)
  })

  it('adds carried debt to this week and reports it', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 120, quotaCarriedIn: 60, sessionsPerWeek: 3, minSessionMinutes: 60 })
    const out = plan(input({ tasks: [t] }))
    expect(out.placements.filter((p) => p.taskId === t.id).reduce((s, p) => s + p.minutes, 0)).toBe(180)
    expect(out.health.some((f) => f.kind === 'quota_debt')).toBe(true)
  })

  it('subtracts minutes already done this week', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 180, quotaDoneThisWeek: 120, sessionsPerWeek: 3, minSessionMinutes: 60 })
    const out = plan(input({ tasks: [t] }))
    expect(out.placements.filter((p) => p.taskId === t.id).reduce((s, p) => s + p.minutes, 0)).toBe(60)
  })

  it('places nothing when the quota is already met', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 120, quotaDoneThisWeek: 150 })
    expect(plan(input({ tasks: [t] })).placements).toEqual([])
  })

  it('never schedules quota sessions in the past', () => {
    const t = task({ kind: 'quota', quotaMinutesWeek: 180, sessionsPerWeek: 3 })
    const out = plan(input({ weekStart: addDaysIso(TODAY, -3), tasks: [t] }))
    for (const p of out.placements) expect(p.date >= TODAY).toBe(true)
  })

  it('falls back to adjacent days when spaced days are full, and reports leftovers', () => {
    const d = days(2, { maxMinutes: 60 })
    const t = task({ kind: 'quota', quotaMinutesWeek: 240, sessionsPerWeek: 3, minSessionMinutes: 60 })
    const out = plan(input({ days: d, tasks: [t] }))
    expect(out.placements).toHaveLength(2)
    expect(out.overflow.find((o) => o.taskId === t.id)?.minutes).toBeGreaterThan(0)
  })
})

describe('plan: routine', () => {
  it('places a routine task on every day', () => {
    const t = task({ kind: 'routine', estimateMinutes: 45 })
    const out = plan(input({ tasks: [t] }))
    expect(out.placements.filter((p) => p.taskId === t.id)).toHaveLength(7)
  })

  it('routine is placed before one-off work', () => {
    const d = days(1, { maxMinutes: 60 })
    const out = plan(input({ days: d, tasks: [task({ id: 'a' }), task({ id: 'r', kind: 'routine' })] }))
    expect(out.placements.map((p) => p.taskId)).toEqual(['r'])
  })
})

describe('plan: priorities', () => {
  it('neglected areas come first', () => {
    const d = days(1, { maxMinutes: 60 })
    const areas = [{ id: 'A', weight: 0.9, lastActive: TODAY }, { id: 'B', weight: 0.1, lastActive: addDaysIso(TODAY, -20) }]
    const out = plan(input({ days: d, areas, tasks: [task({ id: 'a', areaId: 'A' }), task({ id: 'b', areaId: 'B' })] }))
    expect(out.placements[0]?.taskId).toBe('b')
  })

  it('higher area weight wins when neither is neglected', () => {
    const d = days(1, { maxMinutes: 60 })
    const out = plan(input({ days: d, tasks: [task({ id: 'b', areaId: 'B' }), task({ id: 'a', areaId: 'A' })] }))
    expect(out.placements[0]?.taskId).toBe('a')
  })

  it('goal-linked work wins within the same area', () => {
    const d = days(1, { maxMinutes: 60 })
    const out = plan(input({ days: d, tasks: [task({ id: 'a', goalLinked: false }), task({ id: 'b', goalLinked: true })] }))
    expect(out.placements[0]?.taskId).toBe('b')
  })

  it('one-off scheduled for a future day is not pulled earlier', () => {
    const t = task({ scheduledDate: addDaysIso(TODAY, 3) })
    const out = plan(input({ tasks: [t] }))
    expect(out.placements[0]?.date).toBe(addDaysIso(TODAY, 3))
  })
})

describe('plan: health findings', () => {
  it('flags orphan tasks', () => {
    const out = plan(input({ tasks: [task({ goalLinked: false })] }))
    expect(out.health.some((f) => f.kind === 'orphan')).toBe(true)
  })
  it('flags tasks rescheduled more than 3 times', () => {
    const out = plan(input({ tasks: [task({ rescheduleCount: 4 })] }))
    expect(out.health.some((f) => f.kind === 'rescheduled')).toBe(true)
  })
  it('flags idle areas (14+ days)', () => {
    const out = plan(input({ areas: [{ id: 'A', weight: 1, lastActive: addDaysIso(TODAY, -15) }] }))
    expect(out.health.some((f) => f.kind === 'idle_area')).toBe(true)
  })
  it('flags never-worked areas', () => {
    const out = plan(input({ areas: [{ id: 'A', weight: 1, lastActive: null }] }))
    expect(out.health.some((f) => f.kind === 'idle_area')).toBe(true)
  })
})

describe('checkGoalTree', () => {
  const goals = [
    { id: 'p', parentId: null, title: '6-month: 10 chapters' },
    { id: 'c1', parentId: 'p', title: 'month 1' },
    { id: 'c2', parentId: 'p', title: 'month 2' },
  ]
  it('flags children that do not add up to the parent target', () => {
    const krs = [
      { goalId: 'p', unit: 'chapters', start: 0, target: 10 },
      { goalId: 'c1', unit: 'chapters', start: 0, target: 3 },
      { goalId: 'c2', unit: 'chapters', start: 0, target: 3 },
    ]
    expect(checkGoalTree(goals, krs)).toHaveLength(1)
  })
  it('passes when children cover the parent', () => {
    const krs = [
      { goalId: 'p', unit: 'chapters', start: 0, target: 10 },
      { goalId: 'c1', unit: 'chapters', start: 0, target: 5 },
      { goalId: 'c2', unit: 'chapters', start: 0, target: 5 },
    ]
    expect(checkGoalTree(goals, krs)).toEqual([])
  })
  it('ignores different units and goals without children', () => {
    const krs = [
      { goalId: 'p', unit: 'chapters', start: 0, target: 10 },
      { goalId: 'c1', unit: 'hours', start: 0, target: 50 },
    ]
    expect(checkGoalTree([goals[0]!], krs)).toEqual([])
  })
})
