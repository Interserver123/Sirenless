import { requiredDailyMinutes } from '@sirenless/scheduler'
import { useState, type FormEvent } from 'react'
import { Button, Card, Empty, ErrorText, Input, ProgressBar, Select, Title } from '../components/ui'
import { SyllabusImport } from '../components/SyllabusImport'
import { loadAreas, uid } from '../lib/data'
import { today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { friendly, must, useLoad } from '../lib/useLoad'

type Tab = 'clients' | 'study' | 'books'

/** The real-world inputs your goals are made of: clients (DigiPolli), courses, books. */
export function Life() {
  const [tab, setTab] = useState<Tab>('clients')
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title sub="Clients won, syllabus covered and pages read update your key results automatically.">Life</Title>
        <div className="flex gap-1 rounded-[var(--radius-control)] border border-rope p-1">
          {(['clients', 'study', 'books'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-[10px] px-3 py-1 text-sm capitalize ${tab === t ? 'bg-deck text-foam' : 'text-mist'}`}>{t}</button>
          ))}
        </div>
      </div>
      {tab === 'clients' && <Clients />}
      {tab === 'study' && <Study />}
      {tab === 'books' && <Books />}
    </section>
  )
}

/** Create a key result under a goal that auto-updates from this source. */
async function linkKr(goalId: string, title: string, unit: string, target: number, source: 'syllabus' | 'resource', filter: Record<string, string>) {
  must(await supabase.from('key_results').insert({
    user_id: await uid(), goal_id: goalId, title, unit, start_value: 0, target_value: target, auto_source: source, auto_filter: filter,
  }))
}

function GoalPicker({ onPick, label }: { onPick: (goalId: string) => Promise<void>; label: string }) {
  const { data } = useLoad(async () => must(await supabase.from('goals').select('id, title, level').eq('status', 'active').order('start_date')))
  const [g, setG] = useState('')
  const [err, setErr] = useState<string | null>(null)
  if (!data || data.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Select value={g} onChange={(e) => setG(e.target.value)} className="max-w-60">
        <option value="">{label}…</option>
        {data.map((x) => <option key={x.id} value={x.id}>{x.title} ({x.level})</option>)}
      </Select>
      {g && <Button variant="ghost" onClick={() => void onPick(g).then(() => setG('')).catch((x) => setErr(friendly((x as Error).message)))}>Link</Button>}
      {err && <span className="text-coral">{err}</span>}
    </div>
  )
}

// ───────────────────────── Clients ─────────────────────────
function Clients() {
  const { data, error, reload } = useLoad(async () => {
    const [clients, projects, deliverables, areas] = await Promise.all([
      supabase.from('clients').select('*').order('created_at').then(must),
      supabase.from('projects').select('*').then(must),
      supabase.from('deliverables').select('*').order('due_date').then(must),
      loadAreas(),
    ])
    return { clients, projects, deliverables, areas }
  })
  const [err, setErr] = useState<string | null>(null)
  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>
  const active = data.clients.filter((c) => c.status === 'active')
  const mrr = active.reduce((s, c) => s + Number(c.monthly_value), 0)
  const professional = data.areas.find((a) => a.name === 'Professional') ?? data.areas[0]

  async function addClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const won = f.get('status') === 'active'
    try {
      must(await supabase.from('clients').insert({
        user_id: await uid(), name: String(f.get('name')), country: String(f.get('country') ?? ''), industry: String(f.get('industry') ?? ''),
        status: won ? 'active' : 'lead', won_at: won ? today() : null, monthly_value: Number(f.get('value') || 0),
      }))
      form.reset()
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function win(id: string) {
    try {
      must(await supabase.from('clients').update({ status: 'active', won_at: today() }).eq('id', id))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function addDeliverable(projectId: string, title: string, due: string) {
    must(await supabase.from('deliverables').insert({ user_id: await uid(), project_id: projectId, title, due_date: due || null }))
    void reload()
  }
  async function toTask(d: { id: string; title: string; due_date: string | null }) {
    if (!professional) return
    try {
      must(await supabase.from('tasks').insert({
        user_id: await uid(), area_id: professional.id, deliverable_id: d.id, title: d.title, kind: d.due_date ? 'deadline' : 'one_off',
        due_date: d.due_date, requires_focus: true, intent: 'maintain', estimate_minutes: 90,
      }))
      setErr(null)
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><div className="text-xs text-mist">Active clients</div><div className="font-serif text-5xl">{active.length}</div></Card>
        <Card><div className="text-xs text-mist">Monthly recurring</div><div className="font-serif text-5xl">${mrr.toLocaleString()}</div></Card>
        <Card><div className="text-xs text-mist">Leads</div><div className="font-serif text-5xl">{data.clients.filter((c) => c.status === 'lead').length}</div></Card>
      </div>
      <Card>
        <form onSubmit={addClient} className="grid gap-2 sm:grid-cols-[1fr_120px_140px_120px_130px_auto]">
          <Input name="name" required placeholder="ABC Dental" />
          <Input name="country" placeholder="Dubai" />
          <Input name="industry" placeholder="Dental clinic" />
          <Input name="value" type="number" min="0" placeholder="$/month" />
          <Select name="status" defaultValue="lead"><option value="lead">Lead</option><option value="active">Won (active)</option></Select>
          <Button variant="lantern">Add client</Button>
        </form>
        <p className="mt-2 text-xs text-mist">Marking a client as won adds +1 to any "Clients won" key result whose goal covers today.</p>
      </Card>
      <ErrorText msg={err} />
      {data.clients.length === 0 && <Empty>No clients yet.</Empty>}
      {data.clients.map((c) => {
        const projects = data.projects.filter((p) => p.client_id === c.id)
        return (
          <Card key={c.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-mist">{[c.industry, c.country].filter(Boolean).join(' · ')} · ${Number(c.monthly_value)}/mo · {c.status}{c.won_at ? ` since ${c.won_at}` : ''}</div>
              </div>
              {c.status === 'lead' && <Button variant="primary" onClick={() => void win(c.id)}>Mark won</Button>}
            </div>
            {projects.map((p) => (
              <div key={p.id} className="space-y-2 rounded-[var(--radius-control)] bg-deck p-3">
                <div className="text-sm">{p.name} <span className="text-xs text-mist">{p.service}</span></div>
                {data.deliverables.filter((d) => d.project_id === p.id).map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{d.title} <span className="font-mono text-xs text-mist">{d.due_date ?? 'no date'}</span></span>
                    <button className="text-xs text-tide hover:underline" onClick={() => void toTask(d)}>Make focus task</button>
                  </div>
                ))}
                <InlineAdd placeholder="Deliverable (e.g. GBP audit)" withDate onAdd={(t, due) => addDeliverable(p.id, t, due)} />
              </div>
            ))}
            <InlineAdd
              placeholder="New project (e.g. Local SEO retainer)"
              onAdd={async (name) => {
                must(await supabase.from('projects').insert({ user_id: await uid(), client_id: c.id, name, status: 'active' }))
                void reload()
              }}
            />
          </Card>
        )
      })}
    </div>
  )
}

function InlineAdd({ placeholder, withDate, onAdd }: { placeholder: string; withDate?: boolean; onAdd: (text: string, date: string) => Promise<void> }) {
  const [t, setT] = useState('')
  const [d, setD] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!t.trim()) return
        void onAdd(t.trim(), d).then(() => { setT(''); setD('') }).catch((x) => setErr(friendly((x as Error).message)))
      }}
      className="flex gap-2"
    >
      <Input value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} />
      {withDate && <Input type="date" value={d} onChange={(e) => setD(e.target.value)} className="max-w-40" />}
      <Button variant="ghost">Add</Button>
      {err && <span className="text-xs text-coral">{err}</span>}
    </form>
  )
}

// ───────────────────────── Study ─────────────────────────
function Study() {
  const { data, error, reload } = useLoad(async () => {
    const [courses, items, profile] = await Promise.all([
      supabase.from('courses').select('*').order('exam_date').then(must),
      supabase.from('syllabus_items').select('*').order('sort').then(must),
      supabase.from('profiles').select('daily_capacity_minutes').maybeSingle().then((r) => r.data),
    ])
    return { courses, items, capacity: profile?.daily_capacity_minutes ?? 360 }
  })
  const [err, setErr] = useState<string | null>(null)
  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  async function addCourse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    try {
      must(await supabase.from('courses').insert({
        user_id: await uid(), code: String(f.get('code') ?? ''), name: String(f.get('name')), semester: String(f.get('semester') ?? ''),
        exam_date: String(f.get('exam') ?? '') || null,
      }))
      form.reset()
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function toggle(id: string, done: boolean) {
    must(await supabase.from('syllabus_items').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id))
    void reload()
  }

  const day = today()
  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={addCourse} className="grid gap-2 sm:grid-cols-[110px_1fr_120px_160px_auto]">
          <Input name="code" placeholder="ICT-1101" />
          <Input name="name" required placeholder="Physics I" />
          <Input name="semester" placeholder="1-1" />
          <Input name="exam" type="date" title="Exam date" />
          <Button variant="lantern">Add course</Button>
        </form>
      </Card>
      <ErrorText msg={err} />
      {data.courses.length === 0 && <Empty>Add your courses with exam dates. Sirenless works out how many minutes a day each one needs.</Empty>}
      {data.courses.map((c) => {
        const items = data.items.filter((i) => i.course_id === c.id)
        const done = items.filter((i) => i.done_at).length
        const remaining = items.filter((i) => !i.done_at).reduce((s, i) => s + i.est_minutes, 0)
        const daysLeft = c.exam_date ? Math.ceil((new Date(c.exam_date + 'T00:00').getTime() - new Date(day + 'T00:00').getTime()) / 864e5) : null
        const perDay = daysLeft != null ? requiredDailyMinutes(remaining, daysLeft) : null
        const tight = perDay != null && perDay > data.capacity * 0.8 * 0.5 // more than half your daily focus budget
        return (
          <Card key={c.id} className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-medium">{c.code && <span className="mr-2 font-mono text-xs text-mist">{c.code}</span>}{c.name}</div>
                <div className="text-xs text-mist">
                  {done}/{items.length} topics · {remaining} min left
                  {daysLeft != null && ` · exam in ${daysLeft} days`}
                  {perDay != null && Number.isFinite(perDay) && (
                    <span className={tight ? 'text-coral' : 'text-kelp'}> · needs {perDay} min/day</span>
                  )}
                  {perDay === Infinity && <span className="text-coral"> · exam date passed with work left</span>}
                </div>
              </div>
              <GoalPicker label="Track in goal" onPick={async (g) => { await linkKr(g, `${c.name} syllabus`, 'topics', Math.max(1, items.length), 'syllabus', { course_id: c.id }); }} />
            </div>
            <ProgressBar value={items.length ? done / items.length : 0} />
            <div className="space-y-1">
              {items.map((i) => (
                <label key={i.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!!i.done_at} onChange={(e) => void toggle(i.id, e.target.checked)} />
                  <span className={i.done_at ? 'text-mist line-through' : ''}>{i.title}</span>
                  <span className="ml-auto font-mono text-xs text-mist">{i.est_minutes}m</span>
                </label>
              ))}
            </div>
            <SyllabusImport courseId={c.id} startSort={items.length} onDone={reload} />
          </Card>
        )
      })}
    </div>
  )
}

// ───────────────────────── Books ─────────────────────────
function Books() {
  const { data, error, reload } = useLoad(async () => must(await supabase.from('resources').select('*').order('created_at')))
  const [err, setErr] = useState<string | null>(null)
  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    try {
      must(await supabase.from('resources').insert({
        user_id: await uid(), kind: String(f.get('kind')) as 'book' | 'course', title: String(f.get('title')),
        total_units: Number(f.get('total')), unit_name: String(f.get('kind')) === 'book' ? 'pages' : 'lessons',
      }))
      form.reset()
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }
  async function advance(id: string, current: number, total: number, by: number) {
    try {
      must(await supabase.from('resources').update({ done_units: Math.min(total, Math.max(0, current + by)) }).eq('id', id))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[120px_1fr_130px_auto]">
          <Select name="kind" defaultValue="book"><option value="book">Book</option><option value="course">Online course</option></Select>
          <Input name="title" required placeholder="Atomic Habits" />
          <Input name="total" type="number" min="1" required placeholder="pages" />
          <Button variant="lantern">Add</Button>
        </form>
      </Card>
      <ErrorText msg={err} />
      {data.length === 0 && <Empty>Nothing on the shelf yet.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {data.map((r) => (
          <Card key={r.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">{r.title}</div>
                <div className="font-mono text-xs text-mist">{Number(r.done_units)}/{Number(r.total_units)} {r.unit_name}</div>
              </div>
              <span className="font-serif text-3xl">{Math.round((Number(r.done_units) / Number(r.total_units)) * 100)}%</span>
            </div>
            <ProgressBar value={Number(r.done_units) / Number(r.total_units)} />
            <div className="flex flex-wrap gap-2">
              {[10, 25].map((n) => (
                <Button key={n} variant="ghost" onClick={() => void advance(r.id, Number(r.done_units), Number(r.total_units), n)}>+{n}</Button>
              ))}
              <Button variant="ghost" onClick={() => void advance(r.id, Number(r.done_units), Number(r.total_units), -10)}>−10</Button>
            </div>
            <GoalPicker label="Track in goal" onPick={(g) => linkKr(g, r.title, r.unit_name, Number(r.total_units), 'resource', { resource_id: r.id })} />
          </Card>
        ))}
      </div>
    </div>
  )
}
