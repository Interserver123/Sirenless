import { useState, type FormEvent } from 'react'
import { Button, Card, Empty, ErrorText, Field, Input, Select } from '../components/ui'
import { loadDayTasks, uid } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { ai } from '../lib/ai'
import { supabase } from '../lib/supabase'
import { REASONS, type ReasonCategory, type Task, type TaskUpdate } from '../lib/types'
import { friendly, maybe, must, useLoad } from '../lib/useLoad'

/** Nightly ritual: honest review + explicit carry-over decisions. Nothing rolls over silently. */
export function Review() {
  const day = today()
  const { data, error, reload } = useLoad(async () => {
    const [tasks, review] = await Promise.all([
      loadDayTasks(day),
      supabase.from('reviews').select('*').eq('period', 'day').eq('period_start', day).maybeSingle().then(maybe),
    ])
    return { open: tasks.filter((t) => t.status !== 'done' && t.status !== 'dropped'), review }
  }, [day])

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-serif text-4xl leading-none tracking-tight">Nightly review</h2>
        <p className="text-sm text-mist">{day} · 5 minutes. Be honest; the numbers are only useful if they're true.</p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">1. Unfinished tasks: decide each one</h3>
        {data.open.length === 0 ? <Empty>All clear. Nothing to carry over.</Empty> : data.open.map((t) => <CarryOver key={t.id} t={t} day={day} onDone={reload} />)}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">2. Reflect</h3>
        <ReviewForm day={day} initial={data.review} onSaved={reload} />
      </div>
    </section>
  )
}

function CarryOver({ t, day, onDone }: { t: Task; day: string; onDone: () => void }) {
  const [mode, setMode] = useState<'none' | 'shrink' | 'drop'>('none')
  const [estimate, setEstimate] = useState(String(Math.max(15, Math.round((t.estimate_minutes ?? 60) / 2))))
  const [reason, setReason] = useState('')
  const [cat, setCat] = useState<ReasonCategory>('unrealistic_plan')
  const [err, setErr] = useState<string | null>(null)
  const tomorrow = addDays(day, 1)

  async function run(patch: TaskUpdate) {
    try {
      must(await supabase.from('tasks').update(patch).eq('id', t.id))
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-medium">{t.title}</div>
          <div className="text-xs text-mist">
            scheduled {t.scheduled_date} · {t.estimate_minutes ?? '?'} min
            {t.reschedule_count > 0 && ` · rescheduled ${t.reschedule_count}×`}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => void run({ scheduled_date: tomorrow, status: 'scheduled' })}>Tomorrow</Button>
          <Button variant="ghost" onClick={() => setMode('shrink')}>Shrink</Button>
          <Button variant="danger" onClick={() => setMode('drop')}>Drop</Button>
        </div>
      </div>
      {t.reschedule_count >= 3 && mode === 'none' && (
        <p className="text-xs text-coral">You've pushed this {t.reschedule_count} times. Shrink it or drop it. Pushing it again is avoidance.</p>
      )}
      {mode === 'shrink' && (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void run({ estimate_minutes: Number(estimate), scheduled_date: tomorrow, status: 'scheduled' }) }} className="flex items-end gap-2">
          <Field label="Smaller version (minutes)"><Input type="number" min="5" value={estimate} onChange={(e) => setEstimate(e.target.value)} /></Field>
          <Button>Move to tomorrow</Button>
        </form>
      )}
      {mode === 'drop' && (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void run({ status: 'dropped', drop_reason: reason, drop_category: cat }) }} className="grid gap-2 sm:grid-cols-3">
          <Field label="Why drop it?"><Input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Field label="Category">
            <Select value={cat} onChange={(e) => setCat(e.target.value as ReasonCategory)}>
              {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          </Field>
          <div className="flex items-end"><Button variant="danger">Drop task</Button></div>
        </form>
      )}
      <ErrorText msg={err} />
    </Card>
  )
}

function ReviewForm({ day, initial, onSaved }: {
  day: string
  initial: { wins: string; misses: string; lesson: string; reasons: ReasonCategory[] } | null
  onSaved: () => void
}) {
  const [f, setF] = useState({ wins: initial?.wins ?? '', misses: initial?.misses ?? '', lesson: initial?.lesson ?? '' })
  const [reasons, setReasons] = useState<ReasonCategory[]>(initial?.reasons ?? [])
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState(initial != null)
  const [aiText, setAiText] = useState<string | null>(null)
  const [aiBusy, setAiBusy] = useState(false)

  async function runAi(task: 'daily_summary' | 'weekly_review') {
    setAiBusy(true)
    setErr(null)
    try {
      const r = await ai<{ text: string }>(task, { day })
      setAiText(r.text)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setAiBusy(false)
    }
  }

  function toggle(r: ReasonCategory) {
    setReasons((xs) => (xs.includes(r) ? xs.filter((x) => x !== r) : [...xs, r]))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      must(
        await supabase.from('reviews').upsert(
          { user_id: await uid(), period: 'day', period_start: day, ...f, reasons },
          { onConflict: 'user_id,period,period_start' },
        ),
      )
      must(await supabase.rpc('compute_my_score', { p_date: day }))
      setMsg('Saved. Score updated.')
      setSaved(true)
      onSaved()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-3">
        <Field label="What went well?"><Input value={f.wins} onChange={(e) => setF({ ...f, wins: e.target.value })} /></Field>
        <Field label="What didn't happen?"><Input value={f.misses} onChange={(e) => setF({ ...f, misses: e.target.value })} /></Field>
        <div className="space-y-1">
          <span className="text-xs text-mist">Why? (pick all that apply)</span>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button type="button" key={r.value} onClick={() => toggle(r.value)}
                className={`rounded-full border px-3 py-1 text-xs ${reasons.includes(r.value) ? 'border-tide bg-tide/15 text-tide' : 'border-rope text-mist'}`}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <Field label="One lesson for tomorrow"><Input value={f.lesson} onChange={(e) => setF({ ...f, lesson: e.target.value })} /></Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="lantern">Save review</Button>
          {saved && <Button type="button" variant="ghost" disabled={aiBusy} onClick={() => void runAi('daily_summary')}>{aiBusy ? '…' : 'AI 2-line verdict'}</Button>}
          <Button type="button" variant="ghost" disabled={aiBusy} onClick={() => void runAi('weekly_review')}>Weekly review (AI)</Button>
        </div>
        {aiText && <div className="whitespace-pre-wrap border-l-2 border-tide pl-3 text-sm leading-relaxed">{aiText}</div>}
        {msg && <p className="text-sm text-kelp">{msg}</p>}
        <ErrorText msg={err} />
      </form>
    </Card>
  )
}
