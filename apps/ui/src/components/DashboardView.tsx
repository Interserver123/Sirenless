import { Link } from 'react-router'
import { dailyMinutes, goalEta, greeting, radarPoints, watchStreak } from '../lib/dashboard'
import { Button } from './ui'

/** Everything the dashboard renders, already loaded. Pure presentation (also used by the dev preview). */
export interface DashboardData {
  day: string
  now: Date
  overall: { snap_date: string; score: number | null; penalty: number }[]
  areas: { id: string; name: string; color: string; score: number | null; pace: number | null }[]
  goals: { id: string; title: string; areaColor: string; start: string; end: string; progress: number; expected: number }[]
  next: { taskId: string; title: string; start: string | null; minutes: number } | null
  plannedToday: number
  sessions: { started_at: string; actual_minutes: number; status: string }[]
  urgesWeek: number
  brokenWeek: number
  coach: string[]
}

const fmtDate = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function DashboardView({ d }: { d: DashboardData }) {
  const todayScore = d.overall.find((s) => s.snap_date === d.day)
  const yesterday = d.overall.filter((s) => s.snap_date < d.day && s.score != null).at(-1)
  const score = todayScore?.score != null ? Math.round(Number(todayScore.score)) : null
  const delta = score != null && yesterday?.score != null ? score - Math.round(Number(yesterday.score)) : null
  const week = dailyMinutes(d.sessions, d.day, 7)
  const month = dailyMinutes(d.sessions, d.day, 30)
  const streak = watchStreak(month)
  const todayMin = week.at(-1)?.minutes ?? 0

  // one honest sentence: the goal furthest behind its horizon, else the weakest area
  const behind = d.goals
    .map((g) => ({ g, gap: g.expected - g.progress, eta: goalEta(g.start, g.end, g.progress, d.day) }))
    .filter((x) => x.gap > 0.05)
    .sort((a, b) => b.gap - a.gap)[0]
  const verdict = behind
    ? `${behind.g.title} is ${Math.round(behind.gap * 100)} points behind its horizon${behind.eta && behind.eta.lateDays > 0 ? `, heading ${behind.eta.lateDays} days late` : ''}.`
    : d.goals.length
      ? 'Every goal is at or ahead of its horizon. Hold the line.'
      : 'Set a goal with a key result to get a bearing.'

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* ── Hero: bearing + tide ── */}
      <section className="surface relative overflow-hidden rounded-[var(--radius-hero)] lg:col-span-8">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 p-6 pb-28 sm:p-8 sm:pb-32">
          <div>
            <div className="text-xs tracking-[0.18em] text-mist uppercase">
              {greeting(d.now.getHours())} · {d.now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
            <div className="mt-3 flex items-end gap-3">
              {score != null ? (
                <span className="font-serif text-[112px] leading-[0.82] tabular-nums sm:text-[136px]">{score}</span>
              ) : (
                <span className="font-serif text-5xl leading-none text-mist sm:text-6xl">No bearing yet</span>
              )}
              <div className="mb-3 space-y-1">
                {score != null && <div className="text-xs text-mist">bearing / 100</div>}
                {delta != null && (
                  <div className={`font-mono text-sm ${delta >= 0 ? 'text-kelp' : 'text-coral'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} vs yesterday</div>
                )}
                {todayScore && Number(todayScore.penalty) > 0 && <div className="text-xs text-siren">−{Number(todayScore.penalty)} broken sessions</div>}
              </div>
            </div>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-foam/90 sm:text-right">{verdict}</p>
        </div>
        <Tide points={d.overall} />
      </section>

      {/* ── Next stroke: the one lit action ── */}
      <section className="surface flex flex-col justify-between gap-6 rounded-[var(--radius-hero)] p-6 lg:col-span-4">
        <div className="space-y-3">
          <div className="text-xs tracking-[0.18em] text-mist uppercase">Next stroke</div>
          {d.next ? (
            <>
              <div className="font-serif text-3xl leading-tight">{d.next.title}</div>
              <div className="font-mono text-sm text-mist">{d.next.start ? d.next.start.slice(0, 5) : 'any time'} · {d.next.minutes} min</div>
            </>
          ) : (
            <div className="text-sm text-mist">Nothing planned that needs focus. Plan tomorrow tonight, or add a task.</div>
          )}
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Stat label="focused today" value={`${todayMin}m`} />
            <Stat label="planned today" value={`${d.plannedToday}m`} />
          </div>
          {d.next ? (
            <Link to={`/focus?task=${d.next.taskId}`} className="block"><Button variant="lantern" className="w-full py-2.5">Cast off: start focus</Button></Link>
          ) : (
            <Link to="/plan" className="block"><Button variant="primary" className="w-full py-2.5">Open the plan</Button></Link>
          )}
        </div>
      </section>

      {/* ── Sail: areas ── */}
      <section className="surface rounded-[var(--radius-card)] p-6 lg:col-span-4">
        <Header label="Sail" hint="area scores" />
        <Sail areas={d.areas} />
        <ul className="mt-4 space-y-2">
          {d.areas.map((a) => (
            <li key={a.id} className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
              <span className="flex-1">{a.name}</span>
              <PaceDot pace={a.pace} />
              <span className="w-8 text-right font-mono tabular-nums">{a.score != null ? Math.round(a.score) : '—'}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Rhythm: last 7 days ── */}
      <section className="surface flex flex-col rounded-[var(--radius-card)] p-6 lg:col-span-4">
        <Header label="Rhythm" hint="focus minutes, 7 days" />
        <div className="flex items-baseline gap-2">
          <span className="font-serif text-6xl leading-none tabular-nums">{streak}</span>
          <span className="text-sm text-mist">day{streak === 1 ? '' : 's'} on watch</span>
        </div>
        <Bars days={week} />
      </section>

      {/* ── Sirens: what pulled at you ── */}
      <section className="surface flex flex-col justify-between gap-4 rounded-[var(--radius-card)] p-6 lg:col-span-4">
        <div>
          <Header label="Sirens" hint="this week" />
          <div className="flex items-baseline gap-6">
            <div>
              <div className="font-serif text-6xl leading-none text-siren tabular-nums">{d.urgesWeek}</div>
              <div className="text-xs text-mist">blocked attempts</div>
            </div>
            <div>
              <div className={`font-serif text-6xl leading-none tabular-nums ${d.brokenWeek ? 'text-siren' : 'text-foam'}`}>{d.brokenWeek}</div>
              <div className="text-xs text-mist">broken sessions</div>
            </div>
          </div>
        </div>
        {d.coach[0] ? (
          <div className="border-l-2 border-tide pl-3 text-sm leading-relaxed">
            <div className="mb-1 text-[11px] tracking-[0.18em] text-mist uppercase">Coach</div>
            {d.coach[0]}
            {d.coach.length > 1 && <div className="mt-1 text-xs text-mist">+{d.coach.length - 1} more in Review</div>}
          </div>
        ) : (
          <div className="text-sm text-mist">No warnings. The sea is calm.</div>
        )}
        <Link to="/guardian" className="text-xs text-tide hover:underline">Open the siren map →</Link>
      </section>

      {/* ── Horizon lanes: every goal vs where it should be ── */}
      <section className="surface rounded-[var(--radius-card)] p-6 lg:col-span-12">
        <Header label="Horizon" hint="goals vs where you should be today" />
        {d.goals.length === 0 && <div className="text-sm text-mist">No active goals yet.</div>}
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
          {d.goals.map((g) => {
            const eta = goalEta(g.start, g.end, g.progress, d.day)
            const late = eta && eta.lateDays > 0
            return (
              <div key={g.id} className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: g.areaColor }} />
                    <span className="truncate">{g.title}</span>
                  </span>
                  <span className={`shrink-0 font-mono text-xs ${late ? 'text-coral' : eta ? 'text-kelp' : 'text-mist'}`}>
                    {eta ? (late ? `ETA ${fmtDate(eta.finish)} · ${eta.lateDays}d late` : `on pace · ${fmtDate(g.end)}`) : `not started · ends ${fmtDate(g.end)}`}
                  </span>
                </div>
                <Lane progress={g.progress} expected={g.expected} />
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

// ───────────────────────── pieces ─────────────────────────
function Header({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between">
      <span className="text-xs tracking-[0.18em] text-mist uppercase">{label}</span>
      <span className="text-[11px] text-mist/70">{hint}</span>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-control)] bg-deck px-3 py-2">
      <div className="font-mono text-lg tabular-nums">{value}</div>
      <div className="text-[11px] text-mist">{label}</div>
    </div>
  )
}

function PaceDot({ pace }: { pace: number | null }) {
  if (pace == null) return <span className="text-[11px] text-mist">early</span>
  const [c, t] = pace >= 1 ? ['bg-kelp', 'on track'] : pace >= 0.7 ? ['bg-lantern', 'behind'] : ['bg-coral', 'at risk']
  return <span className="flex items-center gap-1 text-[11px] text-mist"><span className={`h-1.5 w-1.5 rounded-full ${c}`} />{t}</span>
}

/** Progress lane: tide fill = where you are, hairline = horizon (expected today), shaded gap when behind. */
function Lane({ progress, expected }: { progress: number; expected: number }) {
  const p = Math.round(Math.min(1, Math.max(0, progress)) * 100)
  const e = Math.round(Math.min(1, Math.max(0, expected)) * 100)
  return (
    <div className="relative h-2 rounded-full bg-deck">
      {e > p && <div className="absolute h-2 rounded-full bg-coral/20" style={{ left: `${p}%`, width: `${e - p}%` }} />}
      <div className="relative h-2 rounded-full bg-gradient-to-r from-tide/60 to-tide transition-[width] duration-700 ease-[var(--ease-calm)]" style={{ width: `${p}%` }} />
      <div className="absolute -top-1.5 h-5 w-px bg-foam/80" style={{ left: `${e}%` }} title={`horizon ${e}%`} />
    </div>
  )
}

/** Radial "sail": each spoke an area, the filled shape your current scores. */
function Sail({ areas }: { areas: DashboardData['areas'] }) {
  if (areas.length < 3) return null
  const S = 280, c = S / 2, r = 86 // padding so spoke labels never clip
  const rings = [25, 50, 75, 100]
  const spoke = (i: number, rr: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / areas.length
    return [c + rr * Math.cos(a), c + rr * Math.sin(a)] as const
  }
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto h-60 w-60" role="img" aria-label="Area scores">
      {rings.map((v) => (
        <polygon key={v} points={radarPoints(areas.map(() => v), c, c, r)} fill="none" stroke="var(--color-rope)" strokeWidth="1" />
      ))}
      {areas.map((_, i) => {
        const [x, y] = spoke(i, r)
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--color-rope)" strokeWidth="1" />
      })}
      <polygon points={radarPoints(areas.map(() => 70), c, c, r)} fill="none" stroke="var(--color-foam)" strokeOpacity="0.35" strokeDasharray="3 4" />
      <polygon
        points={radarPoints(areas.map((a) => a.score ?? 0), c, c, r)}
        fill="var(--color-tide)" fillOpacity="0.18" stroke="var(--color-tide)" strokeWidth="1.5" strokeLinejoin="round"
      />
      {areas.map((a, i) => {
        const [x, y] = spoke(i, ((a.score ?? 0) / 100) * r)
        const [lx, ly] = spoke(i, r + 22)
        return (
          <g key={a.id}>
            <circle cx={x} cy={y} r="3" fill={a.color} />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill="var(--color-mist)">{a.name}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Bars({ days }: { days: { date: string; minutes: number }[] }) {
  const max = Math.max(60, ...days.map((d) => d.minutes))
  return (
    <div className="mt-auto flex h-28 items-end gap-2 pt-6">
      {days.map((d, i) => {
        const isToday = i === days.length - 1
        const h = Math.max(3, (d.minutes / max) * 100)
        return (
          <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5" title={`${d.date}: ${d.minutes} min`}>
            <div className="flex h-20 w-full items-end">
              <div className={`w-full rounded-t-[4px] ${isToday ? 'bg-tide' : d.minutes ? 'bg-tide/35' : 'bg-deck'}`} style={{ height: `${h}%` }} />
            </div>
            <span className={`text-[10px] ${isToday ? 'text-foam' : 'text-mist'}`}>
              {new Date(d.date + 'T00:00').toLocaleDateString('en-GB', { weekday: 'narrow' })}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** 30-day tide: score line over a fading sea, horizon at 70. Fills the bottom of the hero. */
function Tide({ points }: { points: { snap_date: string; score: number | null }[] }) {
  const vals = points.map((p) => (p.score == null ? null : Number(p.score)))
  const w = 800, h = 120
  if (vals.filter((v) => v != null).length < 2) {
    return <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-tide/10 to-transparent" />
  }
  const step = w / Math.max(1, vals.length - 1)
  let line = ''
  vals.forEach((v, i) => {
    if (v == null) return
    const x = i * step, y = h - (v / 100) * (h - 10)
    line += line ? ` L${x},${y}` : `M${x},${y}`
  })
  const first = vals.findIndex((v) => v != null)
  const last = vals.length - 1 - [...vals].reverse().findIndex((v) => v != null)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full sm:h-32" aria-hidden>
      <defs>
        <linearGradient id="hero-tide" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-tide)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--color-tide)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2={w} y1={h - 0.7 * (h - 10)} y2={h - 0.7 * (h - 10)} stroke="var(--color-foam)" strokeOpacity="0.25" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
      <path d={`${line} L${last * step},${h} L${first * step},${h} Z`} fill="url(#hero-tide)" />
      <path d={line} fill="none" stroke="var(--color-tide)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
