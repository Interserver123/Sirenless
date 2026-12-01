import { useEffect, useRef, type ReactNode } from 'react'
import { dayWindow, freeGaps, layoutLanes, toHHMM, type Span } from '../lib/timeline'
import { Button } from './ui'

export interface TodayItem {
  id: string
  title: string
  areaName: string
  areaColor: string
  start: number | null // minutes since midnight
  minutes: number
  requiresFocus: boolean
  have: number // completed focus minutes
  need: number // minutes required for proof of work
  repeating: boolean // routine / quota (done via sessions, never "Done")
  overdueSince: string | null
  rescheduled: number
}

export interface TodayData {
  day: string
  nowMin: number
  dayStart: number
  dayEnd: number
  budget: number // plannable minutes today
  locked: boolean
  focusedToday: number
  items: TodayItem[]
  done: { id: string; title: string; areaColor: string }[]
  fixed: { title: string; start: number; end: number }[]
}

const HOUR_PX = 68

export function TodayView({ d, onFocus, onDone, header }: { d: TodayData; onFocus: (id: string) => void; onDone: (id: string) => void; header?: ReactNode }) {
  const timed = d.items.filter((i) => i.start != null && !i.overdueSince)
  const loose = d.items.filter((i) => i.start == null && !i.overdueSince)
  const overdue = d.items.filter((i) => i.overdueSince)
  const planned = d.items.reduce((s, i) => s + i.minutes, 0)
  // the next stroke: the first focus block that hasn't ended yet, else the first loose focus task
  const next =
    timed.filter((i) => i.requiresFocus && i.start! + i.minutes > d.nowMin).sort((a, b) => a.start! - b.start!)[0] ??
    loose.find((i) => i.requiresFocus) ?? overdue.find((i) => i.requiresFocus)
  const dateLabel = new Date(d.day + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <section className="space-y-5">
      {/* ── header: the day at a glance ── */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="text-xs tracking-[0.18em] text-mist uppercase">{dateLabel}</div>
          <h2 className="mt-1 font-serif text-5xl leading-none tracking-tight">Today</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full border px-2.5 py-1 ${d.locked ? 'border-tide/40 text-tide' : 'border-rope text-mist'}`}>
              {d.locked ? 'Course locked' : 'Course not locked · lock it in Plan'}
            </span>
            {overdue.length > 0 && <span className="rounded-full border border-coral/40 px-2.5 py-1 text-coral">{overdue.length} overdue</span>}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-4 sm:gap-6">
          <DayRing focused={d.focusedToday} planned={planned} />
          <Capacity planned={planned} budget={d.budget} />
        </div>
      </div>

      {header}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Mast d={d} items={timed} nextId={next?.id} onFocus={onFocus} onDone={onDone} />

        <aside className="space-y-4">
          <Tray title="Overdue" tone="coral" empty={null}>
            {overdue.map((i) => <Row key={i.id} i={i} next={i.id === next?.id} onFocus={onFocus} onDone={onDone} note={`since ${i.overdueSince}`} />)}
          </Tray>
          <Tray title="Unscheduled" empty="Everything has a time. Good.">
            {loose.map((i) => <Row key={i.id} i={i} next={i.id === next?.id} onFocus={onFocus} onDone={onDone} />)}
          </Tray>
          <Tray title="Done today" empty="Nothing done yet. The first one is the hardest.">
            {d.done.map((t) => (
              <div key={t.id} className="flex items-center gap-2 text-sm text-mist">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-kelp/20 text-[10px] text-kelp">✓</span>
                <span className="truncate line-through decoration-mist/40">{t.title}</span>
              </div>
            ))}
          </Tray>
        </aside>
      </div>
    </section>
  )
}

// ───────────────────────── header pieces ─────────────────────────
function DayRing({ focused, planned }: { focused: number; planned: number }) {
  const R = 30
  const C = 2 * Math.PI * R
  const frac = planned > 0 ? Math.min(1, focused / planned) : 0
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 80 80" className="h-16 w-16 -rotate-90">
        <circle cx="40" cy="40" r={R} fill="none" stroke="var(--color-deck)" strokeWidth="6" />
        <circle cx="40" cy="40" r={R} fill="none" stroke="var(--color-tide)" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 700ms var(--ease-calm)' }} />
      </svg>
      <div>
        <div className="font-mono text-xl tabular-nums">{focused}<span className="text-mist">/{planned}m</span></div>
        <div className="text-[11px] text-mist">focused / planned</div>
      </div>
    </div>
  )
}

function Capacity({ planned, budget }: { planned: number; budget: number }) {
  const over = planned > budget
  const w = budget > 0 ? Math.min(100, (planned / budget) * 100) : 0
  return (
    <div className="w-full max-w-44 min-w-36 flex-1">
      <div className="mb-1.5 flex justify-between text-[11px] text-mist">
        <span>capacity</span>
        <span className={`font-mono ${over ? 'text-coral' : ''}`}>{planned}/{budget}m</span>
      </div>
      <div className="h-1.5 rounded-full bg-deck">
        <div className={`h-1.5 rounded-full ${over ? 'bg-coral' : 'bg-tide/70'}`} style={{ width: `${w}%` }} />
      </div>
      {over && <div className="mt-1 text-[11px] text-coral">over by {planned - budget}m: cut something</div>}
    </div>
  )
}

// ───────────────────────── the Mast ─────────────────────────
function Mast({ d, items, nextId, onFocus, onDone }: { d: TodayData; items: TodayItem[]; nextId?: string; onFocus: (id: string) => void; onDone: (id: string) => void }) {
  const spans: Span[] = items.map((i) => ({ id: i.id, start: i.start!, end: i.start! + i.minutes }))
  const fixedSpans: Span[] = d.fixed.map((f, k) => ({ id: `fixed-${k}`, start: f.start, end: f.end }))
  const win = dayWindow(d.dayStart, d.dayEnd, [...spans, ...fixedSpans])
  const placed = layoutLanes(spans)
  const byId = new Map(items.map((i) => [i.id, i]))
  const y = (min: number) => ((min - win.from) / 60) * HOUR_PX
  const height = y(win.to)
  const nowVisible = d.nowMin >= win.from && d.nowMin <= win.to
  const gaps = freeGaps({ from: Math.max(win.from, d.nowMin), to: win.to }, [...spans, ...fixedSpans], 45)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // open the timeline at "now" (a little above it), not at dawn
    if (scroller.current && nowVisible) scroller.current.scrollTop = Math.max(0, y(d.nowMin) - 120)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="surface overflow-hidden rounded-[var(--radius-card)]">
      <div className="flex items-baseline justify-between border-b border-rope px-5 py-3">
        <span className="text-xs tracking-[0.18em] text-mist uppercase">The Mast</span>
        <span className="text-[11px] text-mist">{items.length} timed · {toHHMM(win.from)}–{toHHMM(win.to)}</span>
      </div>
      <div ref={scroller} className="max-h-[72vh] overflow-y-auto">
        <div className="relative" style={{ height }}>
          {/* hour grid */}
          {Array.from({ length: (win.to - win.from) / 60 + 1 }, (_, h) => (
            <div key={h} className="absolute inset-x-0 flex items-start" style={{ top: h * HOUR_PX }}>
              <span className="w-14 -translate-y-1/2 pr-3 text-right font-mono text-[10px] text-mist/80">{toHHMM(win.from + h * 60)}</span>
              <div className="h-px flex-1 bg-rope/70" />
            </div>
          ))}
          {/* the mast itself */}
          <div className="absolute top-0 bottom-0 left-[64px] w-px bg-gradient-to-b from-rope via-foam/25 to-rope" />

          {/* fixed blocks: classes, meetings */}
          {d.fixed.map((f, k) => (
            <div key={k} className="absolute right-3 left-[76px] overflow-hidden rounded-[10px] border border-rope px-3 py-1.5 text-xs text-mist"
              style={{ top: y(f.start), height: Math.max(26, y(f.end) - y(f.start)), background: 'repeating-linear-gradient(135deg, rgba(237,230,218,0.035) 0 6px, transparent 6px 12px)' }}>
              {f.title} <span className="font-mono text-[10px]">{toHHMM(f.start)}–{toHHMM(f.end)}</span>
            </div>
          ))}

          {/* open water: usable gaps from now on */}
          {gaps.map((g, k) => (
            <div key={k} className="absolute left-[76px] text-[10px] text-mist/60" style={{ top: y(g.start) + 6 }}>
              open water · {g.end - g.start}m
            </div>
          ))}

          {/* planned blocks hung on the mast */}
          {placed.map((p) => {
            const i = byId.get(p.id)!
            const top = y(p.start)
            const h = Math.max(46, y(p.end) - top - 4)
            const past = p.end <= d.nowMin
            const isNext = i.id === nextId
            const widthPct = 100 / p.lanes
            return (
              <div key={p.id} className="absolute pr-3" style={{ top: top + 2, height: h, left: `calc(76px + (100% - 76px) * ${p.lane * widthPct / 100})`, width: `calc((100% - 76px) * ${widthPct / 100})` }}>
                <div className={`flex h-full flex-col justify-between overflow-hidden rounded-[12px] border bg-deck/90 px-3 py-2 ${isNext ? 'border-tide/50' : 'border-rope'} ${past ? 'opacity-55' : ''}`}
                  style={{ boxShadow: `inset 3px 0 0 ${i.areaColor}` }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{i.title}</div>
                      <div className="font-mono text-[10px] text-mist">{toHHMM(p.start)}–{toHHMM(p.end)} · {i.areaName}{i.rescheduled > 3 ? ` · pushed ${i.rescheduled}×` : ''}</div>
                    </div>
                    {h >= 46 && <Actions i={i} next={isNext} onFocus={onFocus} onDone={onDone} compact={p.lanes > 1} />}
                  </div>
                  {i.requiresFocus && h >= 70 && <ProofBar have={i.have} need={i.need} />}
                </div>
              </div>
            )
          })}

          {/* now */}
          {nowVisible && (
            <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: y(d.nowMin) }}>
              <span className="ml-2 rounded-full bg-tide px-1.5 py-0.5 font-mono text-[10px] text-ink">{toHHMM(d.nowMin)}</span>
              <div className="ml-1 h-px flex-1 bg-tide shadow-[0_0_8px_var(--color-tide)]" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ProofBar({ have, need }: { have: number; need: number }) {
  const frac = Math.min(1, have / Math.max(1, need))
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 flex-1 rounded-full bg-hull">
        <div className={`h-1 rounded-full ${frac >= 1 ? 'bg-kelp' : 'bg-tide/70'}`} style={{ width: `${frac * 100}%` }} />
      </div>
      <span className={`font-mono text-[10px] ${frac >= 1 ? 'text-kelp' : 'text-mist'}`}>{have}/{need}m</span>
    </div>
  )
}

function Actions({ i, next, onFocus, onDone, compact }: { i: TodayItem; next: boolean; onFocus: (id: string) => void; onDone: (id: string) => void; compact?: boolean }) {
  const canDone = !i.repeating && (!i.requiresFocus || i.have >= i.need)
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {i.requiresFocus && (
        <Button variant={next ? 'lantern' : 'primary'} className={compact ? 'px-2 py-1 text-xs' : ''} onClick={() => onFocus(i.id)}>
          {next ? 'Focus now' : 'Focus'}
        </Button>
      )}
      {!i.repeating && (
        <Button variant="ghost" className={compact ? 'px-2 py-1 text-xs' : ''} disabled={!canDone} title={canDone ? 'Mark done' : `Needs ${i.need - i.have} more focus minutes`} onClick={() => onDone(i.id)}>
          ✓
        </Button>
      )}
    </div>
  )
}

// ───────────────────────── side trays ─────────────────────────
function Tray({ title, tone, empty, children }: { title: string; tone?: 'coral'; empty: string | null; children: ReactNode }) {
  const kids = (Array.isArray(children) ? children : [children]).filter(Boolean)
  if (kids.length === 0 && empty === null) return null
  return (
    <div className="surface space-y-3 rounded-[var(--radius-card)] p-4">
      <div className={`text-xs tracking-[0.18em] uppercase ${tone === 'coral' ? 'text-coral' : 'text-mist'}`}>{title}</div>
      {kids.length ? <div className="space-y-2">{kids}</div> : <div className="text-sm text-mist">{empty}</div>}
    </div>
  )
}

function Row({ i, next, onFocus, onDone, note }: { i: TodayItem; next: boolean; onFocus: (id: string) => void; onDone: (id: string) => void; note?: string }) {
  return (
    <div className="space-y-1.5 rounded-[10px] bg-deck/70 p-2.5" style={{ boxShadow: `inset 3px 0 0 ${i.areaColor}` }}>
      <div className="flex items-start justify-between gap-2 pl-1.5">
        <div className="min-w-0">
          <div className="truncate text-sm">{i.title}</div>
          <div className="text-[10px] text-mist">{i.minutes}m · {i.areaName}{note ? ` · ${note}` : ''}</div>
        </div>
        <Actions i={i} next={next} onFocus={onFocus} onDone={onDone} compact />
      </div>
      {i.requiresFocus && <div className="pl-1.5"><ProofBar have={i.have} need={i.need} /></div>}
    </div>
  )
}
