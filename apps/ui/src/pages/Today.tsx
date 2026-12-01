import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { QuickAdd } from '../components/QuickAdd'
import { Button, Card, Empty, ErrorText, Field, Input, Select } from '../components/ui'
import { focusMinutesByTask, loadAreas, loadDayTasks, loadKrs, requiredMinutes, uid } from '../lib/data'
import { today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Area, KeyResult, Task, TaskKind } from '../lib/types'
import { friendly, maybe, must, useLoad } from '../lib/useLoad'

export function Today() {
  const day = today()
  const nav = useNavigate()
  const { data, error, reload } = useLoad(async () => {
    const [dayTasks, areas, krs, profile, dayPlan] = await Promise.all([
      loadDayTasks(day),
      loadAreas(),
      loadKrs(),
      supabase.from('profiles').select('daily_capacity_minutes').maybeSingle().then(maybe),
      supabase.from('day_plans').select('*').eq('plan_date', day).maybeSingle().then(maybe),
    ])
    // routine + quota sessions live in the day plan, not in tasks.scheduled_date
    const items = (dayPlan?.items as { task_id: string; start: string; minutes: number }[] | undefined) ?? []
    const planned = new Map(items.map((i) => [i.task_id, i]))
    const missing = items.map((i) => i.task_id).filter((id) => !dayTasks.some((t) => t.id === id))
    const extra = missing.length ? must(await supabase.from('tasks').select('*').in('id', missing).in('status', ['todo', 'scheduled', 'in_progress'])) : []
    const tasks = [...dayTasks, ...extra].sort((a, b) => (planned.get(a.id)?.start ?? '99').localeCompare(planned.get(b.id)?.start ?? '99'))
    const minutes = await focusMinutesByTask(tasks.map((t) => t.id))
    return { tasks, areas, krs, minutes, planned, locked: dayPlan?.status === 'locked', capacity: profile?.daily_capacity_minutes ?? 360 }
  }, [day])
  const [err, setErr] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  const { tasks, areas, krs, minutes, capacity, planned: slots, locked } = data
  const areaById = new Map(areas.map((a) => [a.id, a]))
  const open = tasks.filter((t) => t.status !== 'done' && t.status !== 'dropped')
  const done = tasks.filter((t) => t.status === 'done' && t.scheduled_date === day)
  const planned = open.reduce((s, t) => s + (slots.get(t.id)?.minutes ?? t.estimate_minutes ?? 0), 0)
  const budget = Math.floor(capacity * 0.8)
  // the next stroke: the first open focus task is the only lit action
  const nextId = open.find((t) => t.requires_focus)?.id

  async function markDone(t: Task) {
    setErr(null)
    try {
      must(await supabase.from('tasks').update({ status: 'done' }).eq('id', t.id))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-4xl leading-none tracking-tight">Today</h2>
          <p className="text-sm text-mist">
            {day} · planned {planned} / {budget} min capacity ·{' '}
            {locked ? <span className="text-tide">🔒 day locked</span> : <span>not locked (lock it in Plan)</span>}
          </p>
        </div>
        <Button onClick={() => setShowAdd((s) => !s)}>{showAdd ? 'Close' : 'Add task'}</Button>
      </div>

      {planned > budget && (
        <ErrorText msg={`Overplanned by ${planned - budget} min. Cut or move tasks. Planning more than you can do is a failure mode too.`} />
      )}
      <QuickAdd areas={areas} day={day} onAdded={() => void reload()} />
      {showAdd && <AddTask areas={areas} krs={krs} day={day} onDone={() => { setShowAdd(false); void reload() }} />}
      <ErrorText msg={err} />

      <div className="space-y-2">
        {open.length === 0 && <Empty>Nothing open. Add tasks or plan tomorrow in Review.</Empty>}
        {open.map((t) => {
          const a = areaById.get(t.area_id)
          const have = minutes[t.id] ?? 0
          const need = requiredMinutes(t)
          const slot = slots.get(t.id)
          const repeating = t.kind === 'quota' || t.kind === 'routine'
          const overdue = !repeating && (t.scheduled_date ?? day) < day
          return (
            <Card key={t.id} className="flex flex-wrap items-center gap-3">
              <span className="w-12 text-sm tabular-nums text-mist">{slot?.start ?? t.scheduled_start?.slice(0, 5) ?? '—'}</span>
              <span className="h-2 w-2 rounded-full" style={{ background: a?.color }} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{t.title}</div>
                <div className="flex flex-wrap gap-2 text-xs text-mist">
                  <span>{a?.name}</span>
                  {slot && <span>{slot.minutes} min planned</span>}
                  <span>{t.kind}</span>
                  {t.intent === 'maintain' && <span>maintain</span>}
                  {t.requires_focus && <span className={have >= need ? 'text-kelp' : ''}>focus {have}/{need} min</span>}
                  {overdue && <span className="text-coral">overdue since {t.scheduled_date}</span>}
                  {t.reschedule_count > 3 && <span className="text-coral">rescheduled {t.reschedule_count}×: break it down or drop it</span>}
                </div>
              </div>
              {t.requires_focus && (
                <Button variant={t.id === nextId ? 'lantern' : 'primary'} onClick={() => nav(`/focus?task=${t.id}`)}>Focus</Button>
              )}
              {!repeating && (
                <Button variant="ghost" onClick={() => markDone(t)} disabled={t.requires_focus && have < need}>
                  Done
                </Button>
              )}
            </Card>
          )
        })}
      </div>

      {done.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-sm text-mist">Completed today</h3>
          {done.map((t) => <div key={t.id} className="text-sm text-mist line-through">{t.title}</div>)}
        </div>
      )}
    </section>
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
