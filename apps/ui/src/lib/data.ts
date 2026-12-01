import { supabase } from './supabase'
import type { Area, GoalStatus, KeyResult, Task } from './types'
import { must } from './useLoad'

export async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Not signed in')
  return id
}

export async function loadAreas(): Promise<Area[]> {
  return must(await supabase.from('life_areas').select('*').eq('archived', false).order('sort'))
}

export async function loadGoals(): Promise<GoalStatus[]> {
  return must(await supabase.from('v_goal_status').select('*').order('start_date'))
}

export async function loadKrs(): Promise<KeyResult[]> {
  return must(await supabase.from('key_results').select('*').order('created_at'))
}

/** Tasks for a day + anything overdue and still open. */
export async function loadDayTasks(day: string): Promise<Task[]> {
  return must(
    await supabase
      .from('tasks')
      .select('*')
      .lte('scheduled_date', day)
      .or(`scheduled_date.eq.${day},status.in.(todo,scheduled,in_progress)`)
      .order('scheduled_date')
      .order('created_at'),
  )
}

/** Completed focus minutes per task. */
export async function focusMinutesByTask(taskIds: string[]): Promise<Record<string, number>> {
  if (taskIds.length === 0) return {}
  const rows = must(
    await supabase.from('focus_sessions').select('task_id, actual_minutes').eq('status', 'completed').in('task_id', taskIds),
  )
  const out: Record<string, number> = {}
  for (const r of rows) if (r.task_id) out[r.task_id] = (out[r.task_id] ?? 0) + r.actual_minutes
  return out
}

/** Minutes a focus task needs before it can be marked done (mirrors the DB trigger). */
export function requiredMinutes(t: Pick<Task, 'estimate_minutes'>): number {
  return Math.max(25, Math.ceil((t.estimate_minutes ?? 25) * 0.8))
}

/** pace = progress / expected, null during first 10% of the period (mirrors fn_pace). */
export function pace(progress: number | null, expected: number | null): number | null {
  if (progress == null || expected == null || expected < 0.1) return null
  return progress / expected
}

export function krProgress(k: Pick<KeyResult, 'start_value' | 'target_value' | 'current_value'>): number {
  const span = k.target_value - k.start_value
  if (span === 0) return 0
  return Math.min(1, Math.max(0, (k.current_value - k.start_value) / span))
}
