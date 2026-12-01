import { useState, type FormEvent } from 'react'
import { GoalDraft, type Draft } from '../components/GoalDraft'
import { Button, Card, Empty, ErrorText, Field, Input, PaceBadge, ProgressBar, Select } from '../components/ui'
import { krProgress, loadAreas, loadGoals, loadKrs, pace, uid } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Area, AutoSource, Curve, GoalLevel, GoalStatus, KeyResult } from '../lib/types'
import { friendly, must, useLoad } from '../lib/useLoad'

const LEVELS: { value: GoalLevel; label: string; days: number }[] = [
  { value: 'year', label: 'Year', days: 365 },
  { value: 'half', label: '6 months', days: 182 },
  { value: 'month', label: 'Month', days: 30 },
  { value: 'week', label: 'Week', days: 7 },
]
const RANK: Record<GoalLevel, number> = { year: 0, half: 1, month: 2, week: 3 }

export function Goals() {
  const { data, error, reload } = useLoad(async () => {
    const [areas, goals, krs] = await Promise.all([loadAreas(), loadGoals(), loadKrs()])
    return { areas, goals, krs }
  })

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  return <GoalsBoard {...data} onChange={() => void reload()} />
}

/** Presentational board (also used by the dev preview). */
export function GoalsBoard({ areas, goals, krs, onChange, draft }: { areas: Area[]; goals: GoalStatus[]; krs: KeyResult[]; onChange: () => void; draft?: Draft }) {
  const [showNew, setShowNew] = useState(false)
  const live = goals.filter((g) => g.status !== 'abandoned')
  const paces = live.map((g) => pace(g.progress, g.expected))
  const count = {
    onTrack: paces.filter((p) => p != null && p >= 1).length,
    behind: paces.filter((p) => p != null && p >= 0.7 && p < 1).length,
    atRisk: paces.filter((p) => p != null && p < 0.7).length,
  }
  const charted = areas.filter((a) => live.some((g) => g.area_id === a.id))
  const uncharted = areas.filter((a) => !live.some((g) => g.area_id === a.id))

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs tracking-[0.18em] text-mist uppercase">The course</div>
          <h2 className="mt-1 font-serif text-5xl leading-none tracking-tight">Goals</h2>
          <p className="mt-3 text-sm text-mist">
            {live.length === 0 ? (
              'Nothing charted yet. Start by saying what the next six months should hold.'
            ) : (
              <>
                <span className="text-foam">{live.length}</span> active
                {count.onTrack > 0 && <> · <span className="text-kelp">{count.onTrack} on track</span></>}
                {count.behind > 0 && <> · <span className="text-lantern">{count.behind} behind</span></>}
                {count.atRisk > 0 && <> · <span className="text-coral">{count.atRisk} at risk</span></>}
              </>
            )}
          </p>
        </div>
        <Button variant="ghost" onClick={() => setShowNew((s) => !s)}>{showNew ? 'Close manual form' : '+ Goal by hand'}</Button>
      </div>

      <GoalDraft areas={areas} onDone={onChange} startOpen={live.length === 0} initialDraft={draft} />
      {showNew && <NewGoal areas={areas} goals={goals} onDone={() => { setShowNew(false); onChange() }} />}

      {charted.map((a) => {
        const list = live
          .filter((g) => g.area_id === a.id)
          .sort((x, y) => RANK[x.level as GoalLevel] - RANK[y.level as GoalLevel])
        return (
          <div key={a.id} className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="h-4 w-1 rounded-full" style={{ background: a.color }} />
              <h3 className="text-sm font-medium">{a.name}</h3>
              <span className="text-xs text-mist">weight {Math.round(Number(a.weight) * 100)}% · {list.length} goal{list.length === 1 ? '' : 's'}</span>
              <span className="h-px flex-1 bg-rope" />
            </div>
            <div className="grid gap-3 xl:grid-cols-2">
              {list.map((g) => <GoalCard key={g.id} g={g} color={a.color} krs={krs.filter((k) => k.goal_id === g.id)} onChange={onChange} />)}
            </div>
          </div>
        )
      })}

      {uncharted.length > 0 && live.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-rope px-4 py-3 text-xs text-mist">
          <span>Uncharted:</span>
          {uncharted.map((a) => (
            <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-deck px-2.5 py-1 text-foam/80">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.color }} />{a.name}
            </span>
          ))}
          <span>· every area with weight needs at least one goal, or its score stays empty.</span>
        </div>
      )}
    </section>
  )
}

function daysLeft(end: string | null): number | null {
  if (!end) return null
  return Math.round((new Date(end + 'T00:00').getTime() - new Date(today() + 'T00:00').getTime()) / 864e5)
}
const fmtDate = (d: string | null) => (d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '?')

function GoalCard({ g, color, krs, onChange }: { g: GoalStatus; color: string; krs: KeyResult[]; onChange: () => void }) {
  const [addKr, setAddKr] = useState(false)
  const p = pace(g.progress, g.expected)
  const pct = Math.round(Math.min(1, Math.max(0, g.progress ?? 0)) * 100)
  const left = daysLeft(g.end_date)
  return (
    <div className="surface relative space-y-4 overflow-hidden rounded-[var(--radius-card)] p-5 pl-6">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-mist">
            <span className="rounded-full border border-rope px-2 py-0.5">{LEVELS.find((l) => l.value === g.level)?.label}</span>
            <span className="font-mono">{fmtDate(g.start_date)} → {fmtDate(g.end_date)}</span>
            {left != null && <span className={left < 0 ? 'text-coral' : ''}>{left < 0 ? `${-left} d past end` : `${left} d left`}</span>}
          </div>
          <div className="mt-2 text-[15px] leading-snug font-medium">{g.title}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-serif text-4xl leading-none tabular-nums">{pct}<span className="text-xl text-mist">%</span></div>
          <div className="mt-1.5"><PaceBadge pace={p} /></div>
        </div>
      </div>
      <ProgressBar value={g.progress ?? 0} expected={g.expected} />
      <div className="space-y-2">
        {krs.map((k) => <KrRow key={k.id} k={k} onChange={onChange} />)}
        {krs.length === 0 && <p className="text-xs text-coral">No key result yet. A goal without a number can't be scored.</p>}
      </div>
      {addKr ? (
        <NewKr goalId={g.id!} onDone={() => { setAddKr(false); onChange() }} />
      ) : (
        <button onClick={() => setAddKr(true)} className="text-xs text-mist hover:text-tide">+ Key result</button>
      )}
    </div>
  )
}

function KrRow({ k, onChange }: { k: KeyResult; onChange: () => void }) {
  const [delta, setDelta] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const auto = k.auto_source !== 'none'

  async function log(e: FormEvent) {
    e.preventDefault()
    const n = Number(delta)
    if (!Number.isFinite(n) || n === 0) return
    try {
      must(await supabase.from('progress_events').insert({ user_id: await uid(), kr_id: k.id, delta: n, source: 'manual' }))
      setDelta('')
      onChange()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <div className="rounded-lg bg-deck p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{k.title}</span>
        <span className="text-mist">
          {Number(k.current_value)} / {Number(k.target_value)} {k.unit}
          {auto && <span className="ml-2 rounded bg-tide/15 px-1.5 text-xs text-tide">auto: {k.auto_source}</span>}
        </span>
      </div>
      <div className="mt-2"><ProgressBar value={krProgress(k)} /></div>
      {!auto && (
        <form onSubmit={log} className="mt-2 flex gap-2">
          <Input type="number" step="any" placeholder="+ progress" value={delta} onChange={(e) => setDelta(e.target.value)} className="max-w-32" />
          <Button variant="ghost">Log</Button>
        </form>
      )}
      <ErrorText msg={err} />
    </div>
  )
}

function NewKr({ goalId, onDone }: { goalId: string; onDone: () => void }) {
  const [f, setF] = useState({ title: '', unit: '', start: '0', target: '', auto: 'none' as AutoSource })
  const [err, setErr] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      must(
        await supabase.from('key_results').insert({
          user_id: await uid(), goal_id: goalId, title: f.title, unit: f.unit,
          start_value: Number(f.start), target_value: Number(f.target), auto_source: f.auto,
        }),
      )
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  return (
    <form onSubmit={save} className="grid gap-2 rounded-lg border border-rope p-3 sm:grid-cols-5">
      <Field label="Key result"><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Chapters finished" /></Field>
      <Field label="Unit"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="chapters" /></Field>
      <Field label="Start"><Input type="number" step="any" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
      <Field label="Target"><Input type="number" step="any" required value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></Field>
      <Field label="Auto-update">
        <Select value={f.auto} onChange={(e) => setF({ ...f, auto: e.target.value as AutoSource })}>
          <option value="none">Manual / sessions</option>
          <option value="focus_minutes">Focus minutes</option>
          <option value="clients_won">Clients won</option>
        </Select>
      </Field>
      <div className="sm:col-span-5"><Button>Add key result</Button></div>
      <div className="sm:col-span-5"><ErrorText msg={err} /></div>
    </form>
  )
}

function NewGoal({ areas, goals, onDone }: { areas: { id: string; name: string }[]; goals: GoalStatus[]; onDone: () => void }) {
  const t = today()
  const [f, setF] = useState({
    area: areas[0]?.id ?? '', level: 'month' as GoalLevel, parent: '', title: '',
    start: t, end: addDays(t, 30), curve: 'linear' as Curve, weight: '1',
  })
  const [err, setErr] = useState<string | null>(null)
  const parents = goals.filter((g) => g.area_id === f.area && RANK[g.level as GoalLevel] < RANK[f.level])

  function setLevel(level: GoalLevel) {
    const days = LEVELS.find((l) => l.value === level)?.days ?? 30
    setF({ ...f, level, parent: '', end: addDays(f.start, days) })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      must(
        await supabase.from('goals').insert({
          user_id: await uid(), area_id: f.area, level: f.level, parent_id: f.parent || null, title: f.title,
          start_date: f.start, end_date: f.end, curve: f.curve, weight: Number(f.weight),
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
        <Field label="Title"><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Finish Physics ch 1–10" /></Field>
        <Field label="Area">
          <Select value={f.area} onChange={(e) => setF({ ...f, area: e.target.value, parent: '' })}>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Horizon">
          <Select value={f.level} onChange={(e) => setLevel(e.target.value as GoalLevel)}>
            {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </Select>
        </Field>
        <Field label="Part of (parent)">
          <Select value={f.parent} onChange={(e) => setF({ ...f, parent: e.target.value })}>
            <option value="">— none —</option>
            {parents.map((g) => <option key={g.id!} value={g.id!}>{g.title}</option>)}
          </Select>
        </Field>
        <Field label="Start"><Input type="date" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label="End"><Input type="date" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <Field label="Progress curve">
          <Select value={f.curve} onChange={(e) => setF({ ...f, curve: e.target.value as Curve })}>
            <option value="linear">Linear (steady)</option>
            <option value="back_loaded">Back-loaded (exam prep, client wins)</option>
            <option value="front_loaded">Front-loaded</option>
          </Select>
        </Field>
        <Field label="Weight in area"><Input type="number" min="0.1" step="0.1" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} /></Field>
        <div className="sm:col-span-4"><Button>Create goal</Button></div>
        <div className="sm:col-span-4"><ErrorText msg={err} /></div>
      </form>
    </Card>
  )
}
