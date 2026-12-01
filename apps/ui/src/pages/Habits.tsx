import { neverMissTwice } from '@sirenless/coach'
import { useState, type FormEvent } from 'react'
import { Button, Card, Empty, ErrorText, Field, Input, Select, Title } from '../components/ui'
import { loadAreas, uid } from '../lib/data'
import { today } from '../lib/dates'
import { cleanStreak, consecutiveMisses, identityVotes, strip, weekAdherence, type Log, type LogStatus } from '../lib/habits'
import { writeOrQueue } from '../lib/offline'
import { supabase } from '../lib/supabase'
import type { Area } from '../lib/types'
import { friendly, must, useLoad } from '../lib/useLoad'

type Habit = Awaited<ReturnType<typeof loadHabits>>['habits'][number]

async function loadHabits() {
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10)
  const [habits, logs] = await Promise.all([
    supabase.from('habits').select('*').eq('archived', false).order('created_at').then(must),
    supabase.from('habit_logs').select('habit_id, log_date, status').gte('log_date', since).then(must),
  ])
  return { habits, logs }
}

/** Atomic Habits, made operational: if-then cues, stacking, two-minute versions, identity votes, never miss twice. */
export function Habits() {
  const day = today()
  const { data, error, reload } = useLoad(async () => {
    const [h, areas] = await Promise.all([loadHabits(), loadAreas()])
    return { ...h, areas }
  }, [day])
  const [showNew, setShowNew] = useState(false)

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  const logsOf = (id: string): Log[] => data.logs.filter((l) => l.habit_id === id).map((l) => ({ log_date: l.log_date, status: l.status }))
  const build = data.habits.filter((h) => h.polarity === 'build')
  const breakers = data.habits.filter((h) => h.polarity === 'break')

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title sub="Make it obvious, attractive, easy, satisfying. Bad habits: the inverse.">Habits</Title>
        <Button variant={data.habits.length === 0 ? 'lantern' : 'ghost'} onClick={() => setShowNew((s) => !s)}>{showNew ? 'Close' : 'New habit'}</Button>
      </div>
      {showNew && <NewHabit areas={data.areas} onDone={() => { setShowNew(false); void reload() }} />}

      <div className="space-y-2">
        <h3 className="font-serif text-2xl">Build</h3>
        {build.length === 0 && <Empty>No habits yet. Start with one, small enough to do on your worst day.</Empty>}
        {build.map((h) => <BuildHabit key={h.id} h={h} logs={logsOf(h.id)} day={day} onChange={reload} />)}
      </div>

      <div className="space-y-2">
        <h3 className="font-serif text-2xl">Break</h3>
        {breakers.length === 0 && <Empty>Name a habit you want gone (reels at night, phone in bed). Write its trigger and what you'll do instead.</Empty>}
        {breakers.map((h) => <BreakHabit key={h.id} h={h} logs={logsOf(h.id)} day={day} onChange={reload} />)}
      </div>
    </section>
  )
}

async function logToday(habitId: string, day: string, status: LogStatus) {
  // works offline: queued and replayed when the connection returns
  await writeOrQueue({ kind: 'upsert', table: 'habit_logs', row: { user_id: await uid(), habit_id: habitId, log_date: day, status }, onConflict: 'habit_id,log_date' })
}

function Strip({ logs, day }: { logs: Log[]; day: string }) {
  const color: Record<LogStatus, string> = { done: 'bg-kelp', minimal: 'bg-kelp/45', missed: 'bg-coral/70', relapse: 'bg-siren' }
  return (
    <div className="flex gap-1" aria-label="last 7 days">
      {strip(logs, day).map((d) => (
        <span key={d.date} title={`${d.date}: ${d.status ?? 'no log'}`} className={`h-2.5 w-5 rounded-sm ${d.status ? color[d.status] : 'bg-deck'}`} />
      ))}
    </div>
  )
}

function BuildHabit({ h, logs, day, onChange }: { h: Habit; logs: Log[]; day: string; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  const todayStatus = logs.find((l) => l.log_date === day)?.status
  const misses = consecutiveMisses(logs, day, h.target_per_week, h.created_at.slice(0, 10))
  const nudge = neverMissTwice(h.title, misses)
  const votes = identityVotes(logs)

  async function mark(s: LogStatus) {
    try {
      await logToday(h.id, day, s)
      onChange()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="font-medium">{h.title}</div>
          <div className="text-xs leading-relaxed text-mist">
            {h.cue_time || h.cue_place ? `At ${h.cue_time?.slice(0, 5) ?? 'my time'}${h.cue_place ? ` in ${h.cue_place}` : ''}` : 'No cue yet'}
            {h.stack_after && ` · after ${h.stack_after}`}
            {h.two_min_version && ` · 2-min version: ${h.two_min_version}`}
          </div>
          {h.identity && (
            <div className="text-xs">
              <span className="font-mono text-tide">{votes}</span> <span className="text-mist">votes for</span> “{h.identity}”
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Strip logs={logs} day={day} />
          <span className="text-xs text-mist">{Math.round(weekAdherence(logs, day, h.target_per_week) * 100)}% of {h.target_per_week}/week</span>
        </div>
      </div>
      {nudge && <p className={`text-sm ${nudge.level === 'alert' ? 'text-coral' : 'text-mist'}`}>{nudge.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant={todayStatus === 'done' ? 'primary' : 'ghost'} onClick={() => void mark('done')}>Done</Button>
        <Button variant={todayStatus === 'minimal' ? 'primary' : 'ghost'} onClick={() => void mark('minimal')}>Two-minute version</Button>
        <Button variant={todayStatus === 'missed' ? 'danger' : 'ghost'} onClick={() => void mark('missed')}>Missed</Button>
      </div>
      <ErrorText msg={err} />
    </Card>
  )
}

function BreakHabit({ h, logs, day, onChange }: { h: Habit; logs: Log[]; day: string; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  const streak = cleanStreak(logs, day, h.created_at.slice(0, 10))
  const todayStatus = logs.find((l) => l.log_date === day)?.status
  async function mark(s: LogStatus) {
    try {
      await logToday(h.id, day, s)
      onChange()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="font-medium">{h.title}</div>
          <div className="text-xs leading-relaxed text-mist">
            {h.trigger_note && `Trigger: ${h.trigger_note}`}
            {h.replacement && ` · Instead: ${h.replacement}`}
          </div>
        </div>
        <div className="text-right">
          <div className="font-serif text-4xl leading-none tabular-nums">{streak}</div>
          <div className="text-xs text-mist">days clean</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={todayStatus === 'done' ? 'primary' : 'ghost'} onClick={() => void mark('done')}>Clean today</Button>
        <Button variant={todayStatus === 'relapse' ? 'siren' : 'ghost'} onClick={() => void mark('relapse')}>I slipped</Button>
        <Strip logs={logs} day={day} />
      </div>
      {todayStatus === 'relapse' && (
        <p className="text-sm text-mist">Logged. One slip is data, not identity. Tomorrow: {h.replacement || 'do the replacement the moment the trigger shows up'}.</p>
      )}
      <ErrorText msg={err} />
    </Card>
  )
}

function NewHabit({ areas, onDone }: { areas: Area[]; onDone: () => void }) {
  const [polarity, setPolarity] = useState<'build' | 'break'>('build')
  const [err, setErr] = useState<string | null>(null)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const s = (k: string) => String(f.get(k) ?? '').trim()
    try {
      must(await supabase.from('habits').insert({
        user_id: await uid(), polarity, title: s('title'), area_id: s('area') || null,
        identity: s('identity'), cue_time: s('cue_time') || null, cue_place: s('cue_place'), stack_after: s('stack_after'),
        two_min_version: s('two_min'), target_per_week: Number(s('target') || 7),
        trigger_note: s('trigger'), replacement: s('replacement'),
      }))
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  return (
    <Card>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
        <Field label="Type">
          <Select value={polarity} onChange={(e) => setPolarity(e.target.value as 'build' | 'break')}>
            <option value="build">Build a habit</option>
            <option value="break">Break a habit</option>
          </Select>
        </Field>
        <div className="sm:col-span-2"><Field label="Habit"><Input name="title" required placeholder={polarity === 'build' ? '20 min DSA' : 'Reels in bed'} /></Field></div>
        {polarity === 'build' ? (
          <>
            <Field label="At (time)"><Input name="cue_time" type="time" /></Field>
            <Field label="In (place)"><Input name="cue_place" placeholder="study desk" /></Field>
            <Field label="After (habit stacking)"><Input name="stack_after" placeholder="Fajr" /></Field>
            <Field label="Two-minute version"><Input name="two_min" placeholder="open the problem and read it" /></Field>
            <Field label="Identity: I am someone who…"><Input name="identity" placeholder="solves problems every day" /></Field>
            <Field label="Times per week"><Input name="target" type="number" min="1" max="7" defaultValue="7" /></Field>
          </>
        ) : (
          <>
            <div className="sm:col-span-2"><Field label="Trigger (when does it happen?)"><Input name="trigger" placeholder="lying in bed after 11 pm with the phone" /></Field></div>
            <Field label="Instead, I will"><Input name="replacement" placeholder="phone on the desk, read 5 pages" /></Field>
          </>
        )}
        <Field label="Area">
          <Select name="area" defaultValue="">
            <option value="">—</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <div className="flex items-end sm:col-span-3"><Button variant="lantern">Save habit</Button></div>
        <div className="sm:col-span-3"><ErrorText msg={err} /></div>
      </form>
    </Card>
  )
}
