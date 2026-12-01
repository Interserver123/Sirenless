import { supabase } from '../lib/supabase'
import { must, useLoad } from '../lib/useLoad'
import { Card, Empty } from './ui'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const BUCKETS = ['0–4', '4–8', '8–12', '12–16', '16–20', '20–24']

/** Pure: urge timestamps → 7×6 grid (weekday × 4-hour bucket, local time) + top targets. */
export function urgeGrid(events: { occurred_at: string; target: string }[]) {
  const grid = Array.from({ length: 7 }, () => Array(6).fill(0) as number[])
  const byTarget = new Map<string, number>()
  for (const e of events) {
    const d = new Date(e.occurred_at)
    grid[d.getDay()]![Math.floor(d.getHours() / 4)]! += 1
    const t = e.target.replace(/\.exe$/i, '').replace(/^com\.|^org\./, '')
    byTarget.set(t, (byTarget.get(t) ?? 0) + 1)
  }
  const max = Math.max(1, ...grid.flat())
  const top = [...byTarget.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  let peak = { day: 0, bucket: 0, n: 0 }
  grid.forEach((row, d) => row.forEach((n, b) => { if (n > peak.n) peak = { day: d, bucket: b, n } }))
  return { grid, max, top, peak, total: events.length }
}

/** When do the sirens call? Every blocked-app attempt is an urge event. */
export function UrgeMap() {
  const { data } = useLoad(async () =>
    must(await supabase.from('urge_events').select('occurred_at, target').gte('occurred_at', new Date(Date.now() - 30 * 864e5).toISOString())),
  )
  if (!data) return null
  const { grid, max, top, peak, total } = urgeGrid(data)
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-2xl">Siren map</h3>
        <span className="text-xs text-mist">{total} blocked attempts in 30 days</span>
      </div>
      {total === 0 ? (
        <Empty>No urges logged yet. Every time Guardian blocks something, it lands here, so you can see when the pull is strongest.</Empty>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="text-[11px] text-mist">
              <thead>
                <tr><th />{BUCKETS.map((b) => <th key={b} className="px-1 pb-1 font-normal">{b}</th>)}</tr>
              </thead>
              <tbody>
                {grid.map((row, d) => (
                  <tr key={d}>
                    <td className="pr-2">{DAYS[d]}</td>
                    {row.map((n, b) => (
                      <td key={b} className="p-0.5">
                        <div
                          className="h-6 w-10 rounded-sm"
                          title={`${DAYS[d]} ${BUCKETS[b]}: ${n}`}
                          style={{ background: n === 0 ? 'var(--color-deck)' : `color-mix(in oklab, var(--color-siren) ${Math.round(20 + (n / max) * 80)}%, var(--color-deck))` }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            Strongest pull: <span className="text-siren">{DAYS[peak.day]} {BUCKETS[peak.bucket]}h</span> ({peak.n}). Plan a fixed block or a walk there; don't rely on willpower.
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-mist">
            {top.map(([t, n]) => <span key={t}><span className="font-mono text-foam">{n}</span> {t}</span>)}
          </div>
        </>
      )}
    </Card>
  )
}
