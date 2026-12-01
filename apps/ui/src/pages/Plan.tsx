import type { Json } from '@sirenless/db-types'
import { checkGoalTree, plan, type PlanOutput } from '@sirenless/scheduler'
import { useState, type FormEvent } from 'react'
import { Button, Card, Empty, ErrorText, Field, Input, PaceBadge, ProgressBar, Select } from '../components/ui'
import { loadGoals, loadKrs, pace, uid } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { loadPlanContext, type DayPlan, type PlanContext } from '../lib/planInput'
import { supabase } from '../lib/supabase'
import type { GoalLevel } from '../lib/types'
import { friendly, must, useLoad } from '../lib/useLoad'

type Tab = 'day' | 'week' | 'goals' | 'setup'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function Plan() {
  const [tab, setTab] = useState<Tab>('day')
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-4xl leading-none tracking-tight">Plan</h2>
        <div className="flex gap-1 rounded-lg border border-rope p-1">
          {([['day', 'Tomorrow'], ['week', 'Week'], ['goals', 'Year → Month'], ['setup', 'Schedule setup']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1 text-sm ${tab === k ? 'bg-deck text-foam' : 'text-mist'}`}>{l}</button>
          ))}
        </div>
      </div>
      {tab === 'day' && <Board key="day" from={addDays(today(), 1)} n={1} />}
      {tab === 'week' && <Board key="week" from={today()} n={7} />}
      {tab === 'goals' && <GoalTree />}
      {tab === 'setup' && <Setup />}
    </section>
  )
}

// ───────────────────────── Board: draft → approve → lock ─────────────────────────
function Board({ from, n }: { from: string; n: number }) {
  const t0 = today()
  const { data: ctx, error, reload } = useLoad(() => loadPlanContext(t0, from, n), [t0, from, n])
  const [draft, setDraft] = useState<PlanOutput | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (error) return <ErrorText msg={error} />
  if (!ctx) return <Empty>Loading…</Empty>
  const title = new Map(ctx.tasks.map((t) => [t.id, t.title]))
  const dates = ctx.input.days.map((d) => d.date)

  async function approve() {
    if (!draft) return
    setBusy(true)
    setErr(null)
    try {
      const payload = dates.map((date, i) => ({
        date,
        items: draft.placements.filter((p) => p.date === date).map((p) => ({ task_id: p.taskId, start: p.start, minutes: p.minutes, reason: p.reason, title: title.get(p.taskId) ?? '' })),
        overflow: i === 0 ? draft.overflow.map((o) => ({ ...o, title: title.get(o.taskId) ?? '' })) : [],
        health: { findings: draft.health.filter((f) => !f.date || f.date === date) },
      }))
      // findings have optional fields → serialize through JSON to satisfy the Json type
      must(await supabase.rpc('apply_day_plans', { p_plans: JSON.parse(JSON.stringify(payload)) as Json }))
      setDraft(null)
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-mist">
          {n === 1 ? `Plan for ${from}` : `Next 7 days: ${from} → ${addDays(from, n - 1)}`} · deterministic scheduler, no AI cost.
          The draft changes nothing until you approve it.
        </div>
        <div className="flex gap-2">
          <Button variant={draft ? 'ghost' : 'lantern'} onClick={() => setDraft(plan(ctx.input))}>{draft ? 'Regenerate draft' : 'Generate draft'}</Button>
          {draft && <Button variant="lantern" disabled={busy} onClick={() => void approve()}>Approve draft</Button>}
        </div>
      </Card>
      <ErrorText msg={err} />

      {draft ? <DraftView draft={draft} dates={dates} title={title} /> : <Saved ctx={ctx} dates={dates} onChange={reload} />}
    </div>
  )
}

function DraftView({ draft, dates, title }: { draft: PlanOutput; dates: string[]; title: Map<string, string> }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-2">
        {dates.map((date) => {
          const items = draft.placements.filter((p) => p.date === date)
          return (
            <Card key={date} className="space-y-2">
              <div className="flex justify-between text-sm font-medium">
                <span>{date} · {WEEKDAYS[new Date(date + 'T00:00').getDay()]}</span>
                <span className="text-mist">{items.reduce((s, p) => s + p.minutes, 0)} min</span>
              </div>
              {items.length === 0 && <Empty>Nothing planned.</Empty>}
              {items.map((p, i) => (
                <div key={i} className="flex justify-between gap-2 text-sm">
                  <span className="tabular-nums text-mist">{p.start}</span>
                  <span className="flex-1 truncate">{title.get(p.taskId)}</span>
                  <span className="text-xs text-mist">{p.minutes}m · {p.reason}</span>
                </div>
              ))}
            </Card>
          )
        })}
      </div>
      <Findings overflow={draft.overflow.map((o) => ({ ...o, title: title.get(o.taskId) ?? '' }))} findings={draft.health} />
    </div>
  )
}

function Findings({ overflow, findings }: { overflow: { title: string; minutes: number; reason: string }[]; findings: { kind: string; message: string }[] }) {
  if (overflow.length === 0 && findings.length === 0) return <Card className="text-sm text-kelp">Plan health: no issues.</Card>
  return (
    <Card className="space-y-2 border-coral/30">
      {overflow.length > 0 && (
        <div>
          <div className="text-sm font-medium text-coral">Didn't fit (you decide: cut, move, or accept)</div>
          {overflow.map((o, i) => <p key={i} className="text-sm">• {o.title}: {o.minutes} min ({o.reason.replace('_', ' ')})</p>)}
        </div>
      )}
      {findings.length > 0 && (
        <div>
          <div className="text-sm font-medium text-coral">Plan health</div>
          {findings.map((f, i) => <p key={i} className="text-sm">• {f.message}</p>)}
        </div>
      )}
    </Card>
  )
}

interface SavedItem { task_id: string; start: string; minutes: number; reason: string; title?: string }

function Saved({ ctx, dates, onChange }: { ctx: PlanContext; dates: string[]; onChange: () => void }) {
  const byDate = new Map(ctx.plans.map((p) => [p.plan_date, p]))
  const taskById = new Map(ctx.tasks.map((t) => [t.id, t]))
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {dates.map((date) => {
        const p = byDate.get(date)
        const items = (p?.items as SavedItem[] | undefined) ?? []
        return (
          <Card key={date} className="space-y-2">
            <div className="flex items-center justify-between text-sm font-medium">
              <span>{date} · {WEEKDAYS[new Date(date + 'T00:00').getDay()]}</span>
              <DayStatus plan={p} onChange={onChange} />
            </div>
            {!p && <Empty>No plan yet. Generate a draft.</Empty>}
            {items.map((it, i) => (
              <PlanRow key={i} it={it} date={date} locked={p?.status === 'locked'} editable={['one_off', 'deadline', 'habit'].includes(taskById.get(it.task_id)?.kind ?? '')} onChange={onChange} />
            ))}
            {p && Array.isArray(p.overflow) && p.overflow.length > 0 && (
              <p className="text-xs text-coral">{p.overflow.length} task(s) didn't fit this plan.</p>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function DayStatus({ plan: p, onChange }: { plan: DayPlan | undefined; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  if (!p) return null
  if (p.status === 'locked') return <span className="rounded-full bg-tide/15 px-2 py-0.5 text-xs text-tide">🔒 locked</span>
  async function lock() {
    try {
      must(await supabase.from('day_plans').update({ status: 'locked' }).eq('id', p!.id))
      onChange()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  return (
    <span className="flex items-center gap-2">
      <span className="text-xs text-mist">draft</span>
      <Button onClick={() => void lock()}>Lock day</Button>
      {err && <span className="text-xs text-coral">{err}</span>}
    </span>
  )
}

/** Manual edit = pin: the scheduler will never move this task again. */
function PlanRow({ it, date, locked, editable, onChange }: { it: SavedItem; date: string; locked: boolean; editable: boolean; onChange: () => void }) {
  const [edit, setEdit] = useState(false)
  const [d, setD] = useState(date)
  const [s, setS] = useState(it.start)
  const [err, setErr] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      must(await supabase.from('tasks').update({ scheduled_date: d, scheduled_start: s, pinned: true }).eq('id', it.task_id))
      setEdit(false)
      onChange()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="tabular-nums text-mist">{it.start}</span>
        <span className="flex-1 truncate">{it.title}</span>
        <span className="text-xs text-mist">{it.minutes}m · {it.reason}</span>
        {editable && !edit && <button className="text-xs text-tide" onClick={() => setEdit(true)}>{locked ? 'Change' : 'Edit'}</button>}
      </div>
      {edit && (
        <form onSubmit={save} className="flex flex-wrap items-end gap-2">
          <Input type="date" value={d} onChange={(e) => setD(e.target.value)} className="max-w-40" />
          <Input type="time" value={s} onChange={(e) => setS(e.target.value)} className="max-w-28" />
          <Button>Pin here</Button>
          <Button type="button" variant="ghost" onClick={() => setEdit(false)}>Cancel</Button>
          {locked && <span className="text-xs text-coral">This day is locked; the change is logged as a plan change.</span>}
        </form>
      )}
      <ErrorText msg={err} />
    </div>
  )
}

// ───────────────────────── Goal tree (Year → 6M → Month → Week) ─────────────────────────
const LEVEL_ORDER: GoalLevel[] = ['year', 'half', 'month', 'week']
const LEVEL_LABEL: Record<GoalLevel, string> = { year: 'Year', half: '6 months', month: 'Month', week: 'Week' }

function GoalTree() {
  const { data, error } = useLoad(async () => {
    const [goals, krs, parents] = await Promise.all([
      loadGoals(),
      loadKrs(),
      // parent links come from the goals table (the view omits parent_id)
      supabase.from('goals').select('id, parent_id, title').then(must),
    ])
    const findings = checkGoalTree(
      parents.map((g) => ({ id: g.id, parentId: g.parent_id, title: g.title })),
      krs.map((k) => ({ goalId: k.goal_id, unit: k.unit, start: Number(k.start_value), target: Number(k.target_value) })),
    )
    return { goals, findings }
  })
  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  return (
    <div className="space-y-4">
      {data.findings.length > 0 && <Findings overflow={[]} findings={data.findings} />}
      {LEVEL_ORDER.map((lvl) => {
        const list = data.goals.filter((g) => g.level === lvl && g.status === 'active')
        return (
          <div key={lvl} className="space-y-2">
            <h3 className="text-sm font-medium text-mist">{LEVEL_LABEL[lvl]}</h3>
            {list.length === 0 && <Empty>No {LEVEL_LABEL[lvl].toLowerCase()} goals.</Empty>}
            {list.map((g) => (
              <Card key={g.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>{g.title}</span>
                  <PaceBadge pace={pace(g.progress, g.expected)} />
                </div>
                <ProgressBar value={g.progress ?? 0} expected={g.expected} />
                <div className="text-xs text-mist">{g.start_date} → {g.end_date}</div>
              </Card>
            ))}
          </div>
        )
      })}
    </div>
  )
}

// ───────────────────────── Setup: day window, capacity, fixed blocks ─────────────────────────
function Setup() {
  const { data, error, reload } = useLoad(async () => {
    const [profile, blocks] = await Promise.all([
      supabase.from('profiles').select('*').maybeSingle().then((r) => r.data),
      supabase.from('fixed_blocks').select('*').order('weekday').order('start_time').then(must),
    ])
    return { profile, blocks }
  })
  const [err, setErr] = useState<string | null>(null)
  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try {
      must(await supabase.from('profiles').update({
        day_start: String(f.get('start')), day_end: String(f.get('end')), daily_capacity_minutes: Number(f.get('cap')),
      }).eq('id', await uid()))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function addBlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    try {
      must(await supabase.from('fixed_blocks').insert({
        user_id: await uid(), title: String(f.get('title')), weekday: Number(f.get('weekday')),
        start_time: String(f.get('start')), end_time: String(f.get('end')),
      }))
      form.reset()
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function remove(id: string) {
    await supabase.from('fixed_blocks').delete().eq('id', id)
    void reload()
  }

  const p = data.profile
  return (
    <div className="space-y-4">
      <ErrorText msg={err} />
      <Card>
        <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-4">
          <Field label="Day starts"><Input name="start" type="time" defaultValue={p?.day_start?.slice(0, 5) ?? '07:00'} /></Field>
          <Field label="Day ends"><Input name="end" type="time" defaultValue={p?.day_end?.slice(0, 5) ?? '23:00'} /></Field>
          <Field label="Max focus minutes / day"><Input name="cap" type="number" min="30" max="1440" defaultValue={p?.daily_capacity_minutes ?? 360} /></Field>
          <div className="flex items-end"><Button>Save</Button></div>
        </form>
        <p className="mt-2 text-xs text-mist">The planner uses 80% of free time inside this window, capped by your max minutes.</p>
      </Card>
      <Card className="space-y-3">
        <div className="text-sm font-medium">Fixed weekly blocks (classes, recurring meetings)</div>
        <form onSubmit={addBlock} className="grid gap-2 sm:grid-cols-5">
          <Input name="title" required placeholder="ICT 1101 class" />
          <Select name="weekday" defaultValue="0">{WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}</Select>
          <Input name="start" type="time" required defaultValue="09:00" />
          <Input name="end" type="time" required defaultValue="10:30" />
          <Button>Add block</Button>
        </form>
        {data.blocks.length === 0 && <Empty>No fixed blocks yet.</Empty>}
        {data.blocks.map((b) => (
          <div key={b.id} className="flex items-center justify-between text-sm">
            <span>{WEEKDAYS[b.weekday]} {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} · {b.title}</span>
            <button className="text-xs text-coral" onClick={() => void remove(b.id)}>Remove</button>
          </div>
        ))}
      </Card>
    </div>
  )
}
