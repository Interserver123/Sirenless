import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { QuickAdd } from '../components/QuickAdd'
import { TodayView, type TodayData, type TodayItem } from '../components/TodayView'
import { Button, Card, Empty, ErrorText, Field, Input, Select } from '../components/ui'
import { focusMinutesByTask, loadAreas, loadDayTasks, loadKrs, requiredMinutes, uid } from '../lib/data'
import { today } from '../lib/dates'
import { weekdayOf } from '../lib/planInput'
import { supabase } from '../lib/supabase'
import { toMin } from '../lib/timeline'
import type { Area, KeyResult, TaskKind } from '../lib/types'
import { friendly, maybe, must, useLoad } from '../lib/useLoad'

export function Today() {
  const day = today()
  const nav = useNavigate()
  const { data, error, reload } = useLoad(async () => {
    const startOfDay = new Date(day + 'T00:00').toISOString()
    const [dayTasks, areas, krs, profile, dayPlan, fixed, sessionsToday, doneToday] = await Promise.all([
      loadDayTasks(day),
      loadAreas(),
      loadKrs(),
      supabase.from('profiles').select('daily_capacity_minutes, day_start, day_end').maybeSingle().then(maybe),
      supabase.from('day_plans').select('*').eq('plan_date', day).maybeSingle().then(maybe),
      supabase.from('fixed_blocks').select('title, start_time, end_time').eq('active', true).eq('weekday', weekdayOf(day)).then(must),
      supabase.from('focus_sessions').select('actual_minutes').eq('status', 'completed').gte('started_at', startOfDay).then(must),
      supabase.from('tasks').select('id, title, area_id').eq('status', 'done').gte('completed_at', startOfDay).then(must),
    ])
    // routine + quota sessions live in the day plan, not in tasks.scheduled_date
    const planItems = (dayPlan?.items as { task_id: string; start: string; minutes: number }[] | undefined) ?? []
    const slot = new Map(planItems.map((i) => [i.task_id, i]))
    const missing = planItems.map((i) => i.task_id).filter((id) => !dayTasks.some((t) => t.id === id))
    const extra = missing.length ? must(await supabase.from('tasks').select('*').in('id', missing).in('status', ['todo', 'scheduled', 'in_progress'])) : []
    const open = [...dayTasks, ...extra].filter((t) => t.status !== 'done' && t.status !== 'dropped')
    const minutes = await focusMinutesByTask(open.map((t) => t.id))
    const areaById = new Map(areas.map((a) => [a.id, a]))
    const now = new Date()

    const items: TodayItem[] = open.map((t) => {
      const s = slot.get(t.id)
      const a = areaById.get(t.area_id)
      const repeating = t.kind === 'quota' || t.kind === 'routine'
      const start = s?.start ?? t.scheduled_start
      return {
        id: t.id, title: t.title, areaName: a?.name ?? '', areaColor: a?.color ?? 'var(--color-mist)',
        start: start ? toMin(start.slice(0, 5)) : null, minutes: s?.minutes ?? t.estimate_minutes ?? 60,
        requiresFocus: t.requires_focus, have: minutes[t.id] ?? 0, need: requiredMinutes(t), repeating,
        overdueSince: !repeating && t.scheduled_date && t.scheduled_date < day ? t.scheduled_date : null,
        rescheduled: t.reschedule_count,
      }
    })
    const view: TodayData = {
      day,
      nowMin: now.getHours() * 60 + now.getMinutes(),
      dayStart: toMin((profile?.day_start ?? '07:00').slice(0, 5)),
      dayEnd: toMin((profile?.day_end ?? '23:00').slice(0, 5)),
      budget: Math.floor((profile?.daily_capacity_minutes ?? 360) * 0.8),
      locked: dayPlan?.status === 'locked',
      focusedToday: sessionsToday.reduce((s, x) => s + x.actual_minutes, 0),
      items,
      done: doneToday.map((t) => ({ id: t.id, title: t.title, areaColor: areaById.get(t.area_id)?.color ?? 'var(--color-mist)' })),
      fixed: fixed.map((f) => ({ title: f.title, start: toMin(f.start_time.slice(0, 5)), end: toMin(f.end_time.slice(0, 5)) })),
    }
    return { view, areas, krs }
  }, [day])
  const [err, setErr] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  async function markDone(id: string) {
    setErr(null)
    try {
      must(await supabase.from('tasks').update({ status: 'done' }).eq('id', id))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <TodayView
      d={data.view}
      onFocus={(id) => nav(`/focus?task=${id}`)}
      onDone={(id) => void markDone(id)}
      header={
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <div className="flex-1"><QuickAdd areas={data.areas} day={day} onAdded={() => void reload()} /></div>
            <Button variant="ghost" className="mt-0.5 shrink-0" onClick={() => setShowAdd((s) => !s)}>{showAdd ? 'Close' : 'More options'}</Button>
          </div>
          {showAdd && <AddTask areas={data.areas} krs={data.krs} day={day} onDone={() => { setShowAdd(false); void reload() }} />}
          <ErrorText msg={err} />
        </div>
      }
    />
  )
}

function AddTask({ areas, krs, day, onDone }: { areas: Area[]; krs: KeyResult[]; day: string; onDone: () => void }) {
  const [f, setF] = useState({
    title: '', area: areas[0]?.id ?? '', kr: '', kind: 'one_off' as TaskKind, focus: true,
    intent: 'grow' as 'grow' | 'maintain', effort: '3', estimate: '60', date: day, due: '', quota: '',
  })
  const [err, setErr] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const kr = krs.find((k) => k.id === f.kr)
    try {
      must(
        await supabase.from('tasks').insert({
          user_id: await uid(), title: f.title, area_id: f.area, kr_id: kr?.id ?? null, goal_id: kr?.goal_id ?? null,
          kind: f.kind, requires_focus: f.focus, intent: f.intent, effort: Number(f.effort),
          estimate_minutes: Number(f.estimate) || null, scheduled_date: f.date,
          due_date: f.due || null, quota_minutes_week: f.kind === 'quota' ? Number(f.quota) || null : null,
        }),
      )
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><Field label="Task"><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="2h self-study: Physics ch 4" /></Field></div>
        <Field label="Area">
          <Select value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Counts toward (key result)">
          <Select value={f.kr} onChange={(e) => setF({ ...f, kr: e.target.value })}>
            <option value="">— not goal-linked —</option>
            {krs.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
          </Select>
        </Field>
        <Field label="Kind">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TaskKind })}>
            <option value="one_off">One-off</option>
            <option value="routine">Routine (daily)</option>
            <option value="deadline">Deadline</option>
            <option value="quota">Long-horizon quota</option>
          </Select>
        </Field>
        <Field label="Estimate (min)"><Input type="number" min="5" value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} /></Field>
        <Field label="Effort (1–5)"><Input type="number" min="1" max="5" value={f.effort} onChange={(e) => setF({ ...f, effort: e.target.value })} /></Field>
        <Field label="Scheduled"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        {f.kind === 'deadline' && <Field label="Due date"><Input type="date" required value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>}
        {f.kind === 'quota' && <Field label="Minutes per week"><Input type="number" min="30" required value={f.quota} onChange={(e) => setF({ ...f, quota: e.target.value })} /></Field>}
        <Field label="Intent">
          <Select value={f.intent} onChange={(e) => setF({ ...f, intent: e.target.value as 'grow' | 'maintain' })}>
            <option value="grow">Grow (moves goals forward)</option>
            <option value="maintain">Maintain (keeps things running)</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={f.focus} onChange={(e) => setF({ ...f, focus: e.target.checked })} />
          Requires a focus session to complete (study, skill, deep client work)
        </label>
        <div className="sm:col-span-4"><Button>Add task</Button></div>
        <div className="sm:col-span-4"><ErrorText msg={err} /></div>
      </form>
    </Card>
  )
}
