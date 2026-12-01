import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { TutorialRequest } from '../components/Tutorial'
import { Button, Card, Empty, ErrorText, Field, Input, Select } from '../components/ui'
import { loadDayTasks, uid } from '../lib/data'
import { mmss, today } from '../lib/dates'
import { writeOrQueue } from '../lib/offline'
import { supabase } from '../lib/supabase'
import type { FocusSession, Task } from '../lib/types'
import { friendly, must, useLoad } from '../lib/useLoad'

const EXIT_WAIT_S = 180

export function Focus() {
  const { data, error, reload } = useLoad(async () => {
    const res = await supabase.from('focus_sessions').select('*').eq('status', 'active').maybeSingle()
    if (res.error) throw new Error(res.error.message)
    const active: FocusSession | null = res.data
    const tasks = (await loadDayTasks(today())).filter((t) => t.requires_focus && t.status !== 'done' && t.status !== 'dropped')
    let task: Task | null = null
    if (active?.task_id) {
      const tr = await supabase.from('tasks').select('*').eq('id', active.task_id).maybeSingle()
      task = tr.data
    }
    return { active, tasks, task }
  })

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  return data.active ? (
    <ActiveSession s={data.active} task={data.task} onEnd={reload} />
  ) : (
    <StartSession tasks={data.tasks} onStart={reload} />
  )
}

function StartSession({ tasks, onStart }: { tasks: Task[]; onStart: () => void }) {
  const [params] = useSearchParams()
  const [taskId, setTaskId] = useState(params.get('task') ?? tasks[0]?.id ?? '')
  const [minutes, setMinutes] = useState(50)
  const [err, setErr] = useState<string | null>(null)

  async function start(e: FormEvent) {
    e.preventDefault()
    try {
      must(await supabase.from('focus_sessions').insert({ user_id: await uid(), task_id: taskId || null, planned_minutes: minutes }))
      if (taskId) await supabase.from('tasks').update({ status: 'in_progress' }).eq('id', taskId)
      onStart()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <section className="mx-auto max-w-lg space-y-4">
      <h2 className="font-serif text-4xl leading-none tracking-tight">Start a focus session</h2>
      <Card>
        <form onSubmit={start} className="space-y-4">
          <Field label="Task">
            <Select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              {tasks.length === 0 && <option value="">— no focus tasks today —</option>}
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </Select>
          </Field>
          <Field label="Length">
            <div className="flex gap-2">
              {[25, 50, 90].map((m) => (
                <Button key={m} type="button" variant={minutes === m ? 'primary' : 'ghost'} onClick={() => setMinutes(m)}>{m} min</Button>
              ))}
              <Input type="number" min="5" max="360" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="max-w-24" />
            </div>
          </Field>
          <p className="text-xs text-mist">
            Once started, the session is locked. Leaving early takes a 3-minute wait plus a written reason, and it counts as a broken session.
            With Guardian armed, blocked apps close and Chrome/Edge restart within ~15 s so blocked sites stop loading,
            including tabs already open (use Restore to get your tabs back).
          </p>
          <Button variant="lantern" className="w-full py-2.5">Cast off: start focus</Button>
          <ErrorText msg={err} />
        </form>
      </Card>
    </section>
  )
}

function ActiveSession({ s, task, onEnd }: { s: FocusSession; task: Task | null; onEnd: () => void }) {
  const nav = useNavigate()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const elapsed = (now - new Date(s.started_at).getTime()) / 1000
  const planned = s.planned_minutes * 60
  const remaining = planned - elapsed
  const [err, setErr] = useState<string | null>(null)
  const [mode, setMode] = useState<'run' | 'complete'>('run')
  const [breath, setBreath] = useState(false)
  const frac = Math.min(1, elapsed / planned)
  const done = remaining <= 0
  const R = 150
  const C = 2 * Math.PI * R

  // Single-tasking: the session covers the whole app (no nav, no other screens).
  return (
    <section className="fixed inset-0 z-40 overflow-y-auto bg-ink">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center gap-8 px-4 py-10 text-center">
        <div className="space-y-1">
          <div className="text-xs tracking-wide text-mist">{done ? 'time reached' : 'on watch'}</div>
          <div className="font-serif text-3xl">{task?.title ?? 'Free focus'}</div>
        </div>

        <div className="relative grid place-items-center">
          {breath && <div className="breath absolute h-[340px] w-[340px] rounded-full border border-tide/40" />}
          <svg viewBox="0 0 340 340" className="h-[300px] w-[300px] -rotate-90 sm:h-[340px] sm:w-[340px]">
            <circle cx="170" cy="170" r={R} fill="none" stroke="var(--color-deck)" strokeWidth="6" />
            <circle
              cx="170" cy="170" r={R} fill="none" stroke={done ? 'var(--color-kelp)' : 'var(--color-tide)'} strokeWidth="6"
              strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
          </svg>
          <div className="absolute font-mono text-6xl tabular-nums sm:text-7xl">
            {remaining >= 0 ? mmss(remaining) : <span className="text-kelp">+{mmss(-remaining)}</span>}
          </div>
        </div>

        <ErrorText msg={err} />
        {mode === 'run' ? (
          <div className="flex items-center gap-3">
            {/* the lantern lights up only once the planned time is reached */}
            <Button variant={done ? 'lantern' : 'ghost'} onClick={() => setMode('complete')}>
              {done ? 'Complete session' : 'End early and save'}
            </Button>
            <button onClick={() => setBreath((b) => !b)} className="text-xs text-mist hover:text-foam">
              {breath ? 'Hide breath guide' : 'Breath guide'}
            </button>
          </div>
        ) : (
          <div className="w-full"><CompleteForm s={s} task={task} onDone={(goToday) => { onEnd(); if (goToday) nav('/today') }} onError={setErr} /></div>
        )}

        <div className="w-full"><ParkingLot sessionId={s.id} /></div>
        <div className="w-full"><TutorialRequest sessionId={s.id} taskId={s.task_id} /></div>
        <EmergencyExit s={s} onExited={() => { onEnd(); nav('/today') }} onError={setErr} />
      </div>
    </section>
  )
}

function CompleteForm({ s, task, onDone, onError }: { s: FocusSession; task: Task | null; onDone: (goToday: boolean) => void; onError: (m: string) => void }) {
  const [units, setUnits] = useState('')
  const [note, setNote] = useState('')

  async function complete(e: FormEvent) {
    e.preventDefault()
    try {
      must(await supabase.from('focus_sessions').update({ status: 'completed', units_done: Number(units) || 0, output_note: note }).eq('id', s.id))
      if (task) {
        // try to close the task; proof-of-work trigger decides
        const r = await supabase.from('tasks').update({ status: 'done' }).eq('id', task.id)
        if (r.error) await supabase.from('tasks').update({ status: 'scheduled' }).eq('id', task.id)
      }
      onDone(true)
    } catch (x) {
      onError(friendly((x as Error).message))
    }
  }

  return (
    <Card>
      <form onSubmit={complete} className="space-y-3 text-left">
        <Field label="What did you produce or learn? (one line)">
          <Input required value={note} onChange={(e) => setNote(e.target.value)} placeholder="Solved 12 kinematics problems, notes for ch 4" />
        </Field>
        <Field label="Units done toward the key result (optional)">
          <Input type="number" step="any" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="e.g. 1 chapter" />
        </Field>
        <Button variant="lantern" className="w-full">Log it and end session</Button>
      </form>
    </Card>
  )
}

function ParkingLot({ sessionId }: { sessionId: string }) {
  const { data, reload } = useLoad(
    async () => must(await supabase.from('distraction_notes').select('*').eq('session_id', sessionId).order('created_at')),
    [sessionId],
  )
  const [text, setText] = useState('')
  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await writeOrQueue({ kind: 'insert', table: 'distraction_notes', row: { user_id: await uid(), session_id: sessionId, body: text.trim() } })
    setText('')
    void reload()
  }
  return (
    <Card className="space-y-2 text-left">
      <div className="text-sm font-medium">Distraction parking lot</div>
      <p className="text-xs text-mist">A thought pulls at you? Write it here and get back to work. You'll see the list after the session.</p>
      <form onSubmit={add} className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message client X about the audit" />
        <Button variant="ghost">Park</Button>
      </form>
      <ul className="space-y-1 text-sm text-mist">{data?.map((n) => <li key={n.id}>• {n.body}</li>)}</ul>
    </Card>
  )
}

function EmergencyExit({ s, onExited, onError }: { s: FocusSession; onExited: () => void; onError: (m: string) => void }) {
  const [requestedAt, setRequestedAt] = useState<string | null>(s.exit_requested_at)
  const [reason, setReason] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  async function request() {
    const r = must(await supabase.from('focus_sessions').update({ exit_requested_at: new Date().toISOString() }).eq('id', s.id).select('exit_requested_at').single())
    setRequestedAt(r?.exit_requested_at ?? new Date().toISOString()) // server-stamped time
  }
  async function cancel() {
    must(await supabase.from('focus_sessions').update({ exit_requested_at: null }).eq('id', s.id))
    setRequestedAt(null)
  }
  async function leave(e: FormEvent) {
    e.preventDefault()
    try {
      must(await supabase.from('focus_sessions').update({ status: 'broken', exit_reason: reason }).eq('id', s.id))
      onExited()
    } catch (x) {
      onError(friendly((x as Error).message))
    }
  }

  if (!requestedAt) {
    return <button onClick={() => void request()} className="text-xs text-mist underline">Emergency exit</button>
  }
  const wait = EXIT_WAIT_S - (now - new Date(requestedAt).getTime()) / 1000
  return (
    <Card className="space-y-3 border-siren/40 text-left">
      <div className="text-sm text-siren">Leaving breaks this session and costs score points. Wait, then write why.</div>
      {wait > 0 ? (
        <div className="flex items-center justify-between text-sm">
          <span>Wait {mmss(wait)}. Is it really an emergency?</span>
          <Button variant="ghost" onClick={() => void cancel()}>Stay focused</Button>
        </div>
      ) : (
        <form onSubmit={leave} className="space-y-2">
          <Input required minLength={10} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you breaking this session?" />
          <div className="flex gap-2">
            <Button variant="siren">Break session</Button>
            <Button type="button" variant="ghost" onClick={() => void cancel()}>Stay focused</Button>
          </div>
        </form>
      )}
    </Card>
  )
}
