import { Card, Empty, ErrorText, PaceBadge, ProgressBar } from '../components/ui'
import { loadAreas, loadGoals, pace } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Snapshot } from '../lib/types'
import { must, useLoad } from '../lib/useLoad'

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(Number(x) * 100)}%`)

export function Dashboard() {
  const day = today()
  const { data, error } = useLoad(async () => {
    // Scores are computed only in SQL. The client just asks for a fresh snapshot of today.
    must(await supabase.rpc('compute_my_score', { p_date: day }))
    const since30 = addDays(day, -29)
    const since14 = addDays(day, -13)
    const since7 = addDays(day, -6)
    const [snaps, areas, goals, stuck, sessions] = await Promise.all([
      supabase.from('score_snapshots').select('*').gte('snap_date', since30).order('snap_date').then(must),
      loadAreas(),
      loadGoals(),
      supabase.from('tasks').select('id,title,reschedule_count').gt('reschedule_count', 3).in('status', ['todo', 'scheduled', 'in_progress']).then(must),
      supabase.from('focus_sessions').select('status, started_at, tasks(area_id)').gte('started_at', since14).then(must),
    ])
    return { snaps, areas, goals, stuck, sessions, since7 }
  }, [day])

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Computing scores…</Empty>
  const { snaps, areas, goals, stuck, sessions, since7 } = data

  const overall = snaps.filter((s) => s.area_id === null)
  const todayOverall = overall.find((s) => s.snap_date === day)
  const todayArea = new Map(snaps.filter((s) => s.snap_date === day && s.area_id).map((s) => [s.area_id!, s]))

  const activeAreas = new Set(
    sessions.filter((s) => s.status === 'completed').map((s) => (s.tasks as { area_id: string } | null)?.area_id).filter(Boolean),
  )
  const idle = areas.filter((a) => !activeAreas.has(a.id))
  const broken = sessions.filter((s) => (s.status === 'broken' || s.status === 'tampered') && s.started_at.slice(0, 10) >= since7).length

  const warnings: string[] = []
  for (const s of todayArea.values()) {
    if (s.alignment != null && Number(s.alignment) < 0.4) {
      const a = areas.find((x) => x.id === s.area_id)
      warnings.push(`${a?.name}: only ${pct(s.alignment)} of focus time went to goal-linked work. You were busy, not progressing.`)
    }
  }
  for (const a of idle) warnings.push(`${a.name}: no completed focus session in 14 days (neglected area).`)
  for (const t of stuck) warnings.push(`"${t.title}" rescheduled ${t.reschedule_count}×: break it down or drop it.`)
  if (broken > 0) warnings.push(`${broken} broken/tampered session(s) in the last 7 days. Each one costs score points.`)

  return (
    <section className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="surface relative overflow-hidden rounded-[var(--radius-hero)] p-6 md:col-span-1">
          <div className="text-xs tracking-wide text-mist">Overall score · {day}</div>
          <div className="mt-2 font-serif text-[112px] leading-[0.9] text-lantern tabular-nums">
            {todayOverall?.score != null ? Math.round(Number(todayOverall.score)) : '—'}
          </div>
          {todayOverall && Number(todayOverall.penalty) > 0 && (
            <div className="mt-2 text-xs text-siren">−{Number(todayOverall.penalty)} for broken sessions this week</div>
          )}
          {todayOverall?.score == null && <div className="mt-2 text-xs text-mist">Add a goal with a key result and plan a task to get a score.</div>}
        </div>
        <div className="surface rounded-[var(--radius-hero)] p-6 md:col-span-2">
          <div className="mb-3 flex items-center justify-between text-xs text-mist">
            <span>Tide · last 30 days</span>
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-tide" />score</span>
              <span className="flex items-center gap-1.5"><span className="h-px w-4 border-t border-dashed border-foam/40" />horizon (70)</span>
            </span>
          </div>
          <Trend points={overall} />
        </div>
      </div>

      {warnings.length > 0 && (
        <Card className="space-y-2">
          <div className="text-xs tracking-wide text-mist">Coach</div>
          {warnings.map((w) => <p key={w} className="text-sm leading-relaxed">{w}</p>)}
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {areas.map((a) => {
          const s = todayArea.get(a.id)
          return (
            <Card key={a.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium">
                  <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />{a.name}
                </span>
                <span className="text-2xl tabular-nums">{s?.score != null ? Math.round(Number(s.score)) : '—'}</span>
              </div>
              <PaceBadge pace={s?.pace == null ? null : Number(s.pace)} />
              <div className="grid grid-cols-2 gap-1 text-xs text-mist">
                <span>Execution {pct(s?.execution)}</span>
                <span>Consistency {pct(s?.consistency)}</span>
                <span>Alignment {pct(s?.alignment)}</span>
                <span>Grow share {pct(s?.grow_share)}</span>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Goals: progress vs where you should be</h3>
        {goals.filter((g) => g.status === 'active').length === 0 && <Empty>No active goals.</Empty>}
        {goals.filter((g) => g.status === 'active').map((g) => (
          <Card key={g.id} className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span>{g.title}</span>
              <PaceBadge pace={pace(g.progress, g.expected)} />
            </div>
            <ProgressBar value={g.progress ?? 0} expected={g.expected} />
            <div className="text-xs text-mist">done {pct(g.progress)} · expected by today {pct(g.expected)} · ends {g.end_date}</div>
          </Card>
        ))}
      </div>
    </section>
  )
}

function Trend({ points }: { points: Snapshot[] }) {
  const vals = points.map((p) => (p.score == null ? null : Number(p.score)))
  if (vals.filter((v) => v != null).length < 2) return <Empty>The trend appears after 2+ days of data.</Empty>
  const w = 600, h = 120
  const step = w / Math.max(1, vals.length - 1)
  let d = ''
  vals.forEach((v, i) => {
    if (v == null) return
    const x = i * step, y = h - (v / 100) * h
    d += d ? ` L${x},${y}` : `M${x},${y}`
  })
  // area under the line fades into the sea (the only decorative gradient allowed)
  const first = vals.findIndex((v) => v != null)
  const last = vals.length - 1 - [...vals].reverse().findIndex((v) => v != null)
  const area = `${d} L${last * step},${h} L${first * step},${h} Z`
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="tide-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-tide)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--color-tide)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#tide-fade)" />
      <line x1="0" x2={w} y1={h * 0.3} y2={h * 0.3} stroke="var(--color-foam)" strokeOpacity="0.35" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="var(--color-tide)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
