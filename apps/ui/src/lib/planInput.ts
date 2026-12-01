import type { DayConfig, PlanInput, PlanTask } from '@sirenless/scheduler'
import { addDays } from './dates'
import { supabase } from './supabase'
import type { Database } from '@sirenless/db-types'
import { must } from './useLoad'

type Row<K extends keyof Database['public']['Tables']> = Database['public']['Tables'][K]['Row']
export type DayPlan = Row<'day_plans'>
export type FixedBlockRow = Row<'fixed_blocks'>
export type Profile = Row<'profiles'>

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number) as [number, number]
  return h * 60 + (m || 0)
}

/** Monday of the week containing `iso` (matches Postgres date_trunc('week')). */
export function mondayOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const dow = new Date(y, m - 1, d).getDay() // 0 = Sunday
  return addDays(iso, dow === 0 ? -6 : 1 - dow)
}

export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d).getDay()
}

export interface PlanContext {
  input: PlanInput
  tasks: Row<'tasks'>[]
  areas: Row<'life_areas'>[]
  plans: DayPlan[]
  fixed: FixedBlockRow[]
  profile: Profile | null
}

/** Load everything the deterministic planner needs for [from, from + n). */
export async function loadPlanContext(today: string, from: string, n: number): Promise<PlanContext> {
  const to = addDays(from, n - 1)
  const weekStart = mondayOf(today)
  const lastWeek = addDays(weekStart, -7)
  const [profile, areas, tasks, fixed, plans, ledger, sessions] = await Promise.all([
    supabase.from('profiles').select('*').maybeSingle().then((r) => r.data),
    supabase.from('life_areas').select('*').eq('archived', false).order('sort').then(must),
    supabase.from('tasks').select('*').in('status', ['todo', 'scheduled', 'in_progress']).then(must),
    supabase.from('fixed_blocks').select('*').eq('active', true).then(must),
    supabase.from('day_plans').select('*').gte('plan_date', from).lte('plan_date', to).then(must),
    supabase.from('quota_ledger').select('*').gte('week_start', lastWeek).then(must),
    supabase.from('focus_sessions').select('started_at, tasks(area_id)').eq('status', 'completed').gte('started_at', addDays(today, -60)).then(must),
  ])

  const dayStart = toMin(profile?.day_start ?? '07:00')
  const dayEnd = toMin(profile?.day_end ?? '23:00')
  const maxMinutes = profile?.daily_capacity_minutes ?? undefined
  const planByDate = new Map(plans.map((p) => [p.plan_date, p]))

  const days: DayConfig[] = Array.from({ length: n }, (_, i) => {
    const date = addDays(from, i)
    const wd = weekdayOf(date)
    return {
      date, dayStart, dayEnd, maxMinutes,
      locked: planByDate.get(date)?.status === 'locked',
      fixed: fixed.filter((b) => b.weekday === wd).map((b) => ({ start: toMin(b.start_time), end: toMin(b.end_time) })),
    }
  })

  const lastActive = new Map<string, string>()
  for (const s of sessions) {
    const area = (s.tasks as { area_id: string } | null)?.area_id
    const d = s.started_at.slice(0, 10)
    if (area && (!lastActive.has(area) || d > lastActive.get(area)!)) lastActive.set(area, d)
  }

  const planTasks: PlanTask[] = tasks.map((t) => {
    let done = 0
    let carried = 0
    if (t.kind === 'quota') {
      const cur = ledger.find((l) => l.task_id === t.id && l.week_start === weekStart)
      const prev = ledger.find((l) => l.task_id === t.id && l.week_start === lastWeek)
      if (cur) {
        done = cur.done_minutes
        carried = cur.carried_in_minutes
      } else if (prev) {
        carried = Math.max(0, prev.quota_minutes + prev.carried_in_minutes - prev.done_minutes)
      }
    }
    return {
      id: t.id, title: t.title, kind: t.kind, areaId: t.area_id,
      estimateMinutes: t.estimate_minutes, minSessionMinutes: t.min_session_minutes,
      dueDate: t.due_date, scheduledDate: t.scheduled_date, scheduledStart: t.scheduled_start?.slice(0, 5) ?? null,
      pinned: t.pinned, goalLinked: t.goal_id != null || t.kr_id != null, rescheduleCount: t.reschedule_count,
      quotaMinutesWeek: t.quota_minutes_week, sessionsPerWeek: t.sessions_per_week,
      quotaDoneThisWeek: done, quotaCarriedIn: carried,
    }
  })

  return {
    input: {
      today, weekStart, days, tasks: planTasks,
      areas: areas.map((a) => ({ id: a.id, weight: Number(a.weight), lastActive: lastActive.get(a.id) ?? null })),
    },
    tasks, areas, plans, fixed, profile,
  }
}
