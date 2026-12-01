import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Scene, SCENES } from '../components/focus/Scene'
import { SoundMixer } from '../components/focus/SoundMixer'
import { STYLES, TimerFace } from '../components/focus/TimerFace'
import { TutorialRequest } from '../components/Tutorial'
import { Button, Card, Empty, ErrorText, Field, Input, Select } from '../components/ui'
import { ambient } from '../lib/ambient'
import { isAndroid } from '../lib/android'
import { loadDayTasks, uid } from '../lib/data'
import { mmss, today } from '../lib/dates'
import { loadImage, loadPrefs, savePrefs, saveImage, type FocusPrefs } from '../lib/focusPrefs'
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
  return (
    <FocusRoom immersive={!!data.active}>
      {data.active ? (
        <ActiveSession s={data.active} task={data.task} onEnd={reload} />
      ) : (
        <StartSession tasks={data.tasks} onStart={reload} />
      )}
    </FocusRoom>
  )
}

// ───────────────────────── the room: scene, toolbar, preferences ─────────────────────────
type Panel = 'scene' | 'sound' | 'style' | null

function FocusRoom({ immersive, children }: { immersive: boolean; children: ReactNode }) {
  const [prefs, setPrefs] = useState<FocusPrefs>(loadPrefs)
  const [image, setImage] = useState<string | null>(loadImage)
  const [panel, setPanel] = useState<Panel>(null)
  const [chrome, setChrome] = useState(true)
  const [isFull, setIsFull] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null)

  const update = useCallback((p: Partial<FocusPrefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...p }
      savePrefs(next)
      return next
    })
  }, [])

  // during a session the controls fade after 3 s of stillness
  useEffect(() => {
    if (!immersive) return setChrome(true)
    const wake = () => {
      setChrome(true)
      if (idle.current) clearTimeout(idle.current)
      idle.current = setTimeout(() => setChrome(false), 3000)
    }
    wake()
    window.addEventListener('mousemove', wake)
    window.addEventListener('touchstart', wake)
    window.addEventListener('keydown', wake)
    return () => {
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('touchstart', wake)
      window.removeEventListener('keydown', wake)
      if (idle.current) clearTimeout(idle.current)
    }
  }, [immersive])

  useEffect(() => {
    const on = () => setIsFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  // sound keeps playing between the start screen and the session; stop it when leaving the focus room
  useEffect(() => () => ambient().stopAll(), [])

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      /* not supported here */
    }
  }

  async function pickImage(file: File) {
    setErr(null)
    try {
      setImage(await saveImage(file))
      update({ scene: 'custom' })
    } catch (x) {
      setErr((x as Error).message)
    }
  }

  const visible = chrome || panel !== null
  const tool = (id: Exclude<Panel, null>, label: string) => (
    <button
      onClick={() => setPanel(panel === id ? null : id)}
      className={`rounded-full px-4 py-2 text-sm transition-colors ${panel === id ? 'bg-foam text-ink' : 'text-foam/85 hover:bg-foam/10'}`}
    >
      {label}
    </button>
  )

  return (
    <section className="fixed inset-0 z-40 overflow-hidden bg-ink text-foam">
      <Scene id={prefs.scene} image={image} />
      <div className="relative z-10 flex h-full flex-col overflow-y-auto"><StyleCtx.Provider value={prefs.style}>{children}</StyleCtx.Provider></div>

      {/* floating dock */}
      <div className={`chrome ${visible ? '' : 'chrome-hidden'} absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-3 px-4`}>
        {panel && (
          <div className="w-full max-w-md rounded-[var(--radius-card)] border border-rope bg-hull/95 p-4 shadow-2xl">
            {panel === 'scene' && (
              <div className="grid grid-cols-3 gap-2">
                {SCENES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => (s.id === 'custom' && !image ? document.getElementById('focus-image')?.click() : update({ scene: s.id }))}
                    className={`rounded-[10px] border px-2 py-2 text-xs ${prefs.scene === s.id ? 'border-tide text-tide' : 'border-rope text-mist hover:text-foam'}`}
                  >
                    {s.label}
                  </button>
                ))}
                <label className="col-span-3 cursor-pointer text-center text-xs text-tide hover:underline">
                  {image ? 'Replace your image' : 'Upload an image'}
                  <input id="focus-image" type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickImage(f) }} />
                </label>
                {err && <p className="col-span-3 text-xs text-coral">{err}</p>}
              </div>
            )}
            {panel === 'style' && (
              <div className="grid grid-cols-3 gap-2">
                {STYLES.map((s) => (
                  <button key={s.id} onClick={() => update({ style: s.id })}
                    className={`rounded-[10px] border px-2 py-3 text-sm ${prefs.style === s.id ? 'border-tide text-tide' : 'border-rope text-mist hover:text-foam'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            {panel === 'sound' && <SoundMixer volumes={prefs.volumes} onChange={(v) => update({ volumes: v })} />}
          </div>
        )}
        <div className="flex items-center gap-1 rounded-full border border-rope bg-hull/85 p-1">
          {tool('scene', 'Scene')}
          {tool('sound', 'Sound')}
          {tool('style', 'Timer')}
          {!isAndroid() && (
            <button onClick={() => void toggleFull()} className="rounded-full px-4 py-2 text-sm text-foam/85 hover:bg-foam/10">
              {isFull ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/** The chosen timer style, for the session view. */
const StyleCtx = createContext<FocusPrefs['style'] >('ring')

// ───────────────────────── before the session ─────────────────────────
function StartSession({ tasks, onStart }: { tasks: Task[]; onStart: () => void }) {
  const [params] = useSearchParams()
  const [taskId, setTaskId] = useState(params.get('task') ?? tasks[0]?.id ?? '')
  const [minutes, setMinutes] = useState(50)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function start(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      must(await supabase.from('focus_sessions').insert({ user_id: await uid(), task_id: taskId || null, planned_minutes: minutes }))
      if (taskId) await supabase.from('tasks').update({ status: 'in_progress' }).eq('id', taskId)
      onStart()
    } catch (x) {
      setErr(friendly((x as Error).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col px-4 pt-6 pb-28">
      <Link to="/today" className="self-start text-sm text-foam/70 hover:text-foam">← Back</Link>
      <div className="my-auto w-full max-w-md self-center">
        <div className="mb-6 text-center">
          <div className="text-xs tracking-[0.2em] text-foam/60 uppercase">Set the watch</div>
          <div className="mt-2 font-mono text-7xl tabular-nums" style={{ textShadow: '0 2px 30px rgba(5,7,13,0.7)' }}>{mmss(minutes * 60)}</div>
        </div>
        <form onSubmit={start} className="space-y-5 rounded-[var(--radius-hero)] border border-rope bg-hull/92 p-6">
          <Field label="Task">
            <Select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">Free focus (not linked to a task)</option>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </Select>
          </Field>
          <Field label="Length">
            <div className="flex flex-wrap gap-2">
              {[25, 50, 90].map((m) => (
                <Button key={m} type="button" variant={minutes === m ? 'primary' : 'ghost'} onClick={() => setMinutes(m)}>{m} min</Button>
              ))}
              <Input type="number" min="5" max="360" value={minutes} onChange={(e) => setMinutes(Math.max(5, Number(e.target.value) || 5))} className="max-w-24" aria-label="Custom minutes" />
            </div>
          </Field>
          <Button variant="lantern" disabled={busy} className="w-full py-3 text-base">{busy ? 'Casting off…' : 'Cast off: start focus'}</Button>
          <p className="text-[11px] leading-relaxed text-mist">
            Locked once it starts. Leaving early takes a 3-minute wait and a reason, and counts as broken. With Guardian armed, blocked apps close
            and Chrome/Edge restart so blocked sites stop loading.
          </p>
          <ErrorText msg={err} />
        </form>
        <p className="mt-4 text-center text-xs text-foam/60">Pick a scene and a sound below. They stay with you into the session.</p>
      </div>
    </div>
  )
}

// ───────────────────────── during the session ─────────────────────────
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
  const [drawer, setDrawer] = useState(false)
  const done = remaining <= 0
  const timerStyle = useContext(StyleCtx)

  return (
    <div className="flex min-h-full flex-col px-4 pt-6 pb-28">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[11px] tracking-[0.2em] text-foam/60 uppercase">{done ? 'time reached' : 'on watch'}</div>
          <div className="font-serif text-2xl sm:text-3xl" style={{ textShadow: '0 2px 20px rgba(5,7,13,0.7)' }}>{task?.title ?? 'Free focus'}</div>
        </div>
        <button onClick={() => setDrawer((d) => !d)} className="rounded-full border border-rope bg-hull/80 px-4 py-2 text-sm text-foam/85 hover:text-foam">
          {drawer ? 'Close' : 'Notes & tools'}
        </button>
      </div>

      <div className="my-auto flex flex-col items-center gap-10 py-8">
        <TimerFace style={timerStyle} remaining={remaining} frac={Math.min(1, elapsed / planned)} breath={breath} />
        <ErrorText msg={err} />
        {mode === 'run' ? (
          <div className="flex items-center gap-3">
            {/* the lantern lights up only once the planned time is reached */}
            <Button variant={done ? 'lantern' : 'ghost'} className={done ? 'px-6 py-2.5 text-base' : 'bg-hull/70'} onClick={() => setMode('complete')}>
              {done ? 'Complete session' : 'End early and save'}
            </Button>
            <button onClick={() => setBreath((b) => !b)} className="text-xs text-foam/60 hover:text-foam">
              {breath ? 'Hide breath guide' : 'Breath guide'}
            </button>
          </div>
        ) : (
          <div className="w-full max-w-md"><CompleteForm s={s} task={task} onDone={(goToday) => { onEnd(); if (goToday) nav('/today') }} onError={setErr} /></div>
        )}
      </div>

      {/* side drawer: everything that isn't the work */}
      <aside className={`fixed top-0 right-0 z-30 h-full w-full max-w-sm overflow-y-auto border-l border-rope bg-hull/97 p-5 transition-transform duration-300 ease-[var(--ease-calm)] ${drawer ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs tracking-[0.2em] text-mist uppercase">Notes & tools</span>
          <button className="text-sm text-mist hover:text-foam" onClick={() => setDrawer(false)}>Close</button>
        </div>
        <div className="space-y-4">
          <ParkingLot sessionId={s.id} />
          <TutorialRequest sessionId={s.id} taskId={s.task_id} />
          <div className="pt-4"><EmergencyExit s={s} onExited={() => { onEnd(); nav('/today') }} onError={setErr} /></div>
        </div>
      </aside>
    </div>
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
