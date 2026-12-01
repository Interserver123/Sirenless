import type { Database } from '@sirenless/db-types'

type T = Database['public']['Tables']
type V = Database['public']['Views']
type E = Database['public']['Enums']

export type Area = T['life_areas']['Row']
export type Goal = T['goals']['Row']
export type GoalStatus = V['v_goal_status']['Row']
export type KeyResult = T['key_results']['Row']
export type Task = T['tasks']['Row']
export type TaskInsert = T['tasks']['Insert']
export type TaskUpdate = T['tasks']['Update']
export type FocusSession = T['focus_sessions']['Row']
export type Snapshot = T['score_snapshots']['Row']
export type Review = T['reviews']['Row']

export type GoalLevel = E['goal_level']
export type Curve = E['expected_curve']
export type TaskKind = E['task_kind']
export type ReasonCategory = E['reason_category']
export type AutoSource = E['kr_auto_source']

export const REASONS: { value: ReasonCategory; label: string }[] = [
  { value: 'fatigue', label: 'Fatigue' },
  { value: 'client_urgent', label: 'Urgent client work' },
  { value: 'distraction', label: 'Distraction' },
  { value: 'unrealistic_plan', label: 'Unrealistic plan' },
  { value: 'health', label: 'Health' },
  { value: 'external', label: 'External event' },
  { value: 'other', label: 'Other' },
]
