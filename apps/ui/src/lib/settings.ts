import type { Json } from '@sirenless/db-types'
import { uid } from './data'
import { addDays, today } from './dates'
import { computeReminders, DEFAULT_REMINDERS, deliver, type ReminderSettings } from './reminders'
import { supabase } from './supabase'
import { must } from './useLoad'

/** profiles.settings (jsonb). Score weights are read by fn_compute_snapshot in SQL. */
export interface AppSettings {
  w_pace: number
  w_execution: number
  w_consistency: number
  ai_budget_usd: number
  reminders: ReminderSettings
}

export const DEFAULTS: AppSettings = { w_pace: 0.55, w_execution: 0.25, w_consistency: 0.2, ai_budget_usd: 10, reminders: DEFAULT_REMINDERS }

export async function loadSettings(): Promise<AppSettings> {
  const { data } = await supabase.from('profiles').select('settings').maybeSingle()
  const s = (data?.settings ?? {}) as Partial<AppSettings>
  return { ...DEFAULTS, ...s, reminders: { ...DEFAULT_REMINDERS, ...(s.reminders ?? {}) } }
}

export async function saveSettings(next: AppSettings): Promise<void> {
  const sum = next.w_pace + next.w_execution + next.w_consistency
  if (Math.abs(sum - 1) > 0.001) throw new Error(`Score weights must add up to 100% (now ${Math.round(sum * 100)}%).`)
  must(await supabase.from('profiles').update({ settings: next as unknown as NonNullable<Json> }).eq('id', await uid()))
  void syncReminders()
}

/** Recompute and (re)schedule today's reminders on this device. */
export async function syncReminders(): Promise<void> {
  try {
    const day = today()
    const [s, plan, habits] = await Promise.all([
      loadSettings(),
      supabase.from('day_plans').select('items').eq('plan_date', day).maybeSingle().then((r) => r.data),
      supabase.from('habits').select('id, title, cue_time, two_min_version').eq('archived', false).eq('polarity', 'build').then((r) => r.data ?? []),
    ])
    const items = (plan?.items as { task_id: string; start: string; title?: string }[] | undefined) ?? []
    await deliver(computeReminders(s.reminders, day, addDays(day, 1), new Date(), items, habits))
  } catch {
    /* reminders are best-effort */
  }
}
