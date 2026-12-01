/** Pure layout maths for the Today "Mast" timeline (tested). Times are minutes since midnight. */

export const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + (m || 0)
}
export const toHHMM = (min: number): string =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`

export interface Span {
  id: string
  start: number
  end: number
}

export interface Placed extends Span {
  lane: number
  lanes: number
}

/**
 * Greedy interval colouring: overlapping items get side-by-side lanes; each cluster of overlaps shares
 * the same lane count so widths line up. Non-overlapping items take the full width.
 */
export function layoutLanes(spans: Span[]): Placed[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Placed[] = []
  let cluster: Placed[] = []
  let clusterEnd = -Infinity
  const flush = () => {
    const lanes = cluster.reduce((m, p) => Math.max(m, p.lane + 1), 1)
    cluster.forEach((p) => (p.lanes = lanes))
    out.push(...cluster)
    cluster = []
  }
  for (const s of sorted) {
    if (s.start >= clusterEnd && cluster.length) flush()
    const used = new Set(cluster.filter((p) => p.end > s.start).map((p) => p.lane))
    let lane = 0
    while (used.has(lane)) lane++
    cluster.push({ ...s, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, s.end)
  }
  if (cluster.length) flush()
  return out
}

/** Visible window: the profile's day, stretched to include anything scheduled outside it, rounded to hours. */
export function dayWindow(dayStart: number, dayEnd: number, spans: Span[]): { from: number; to: number } {
  const from = Math.min(dayStart, ...spans.map((s) => s.start))
  const to = Math.max(dayEnd, ...spans.map((s) => s.end))
  return { from: Math.floor(from / 60) * 60, to: Math.min(24 * 60, Math.ceil(to / 60) * 60) }
}

/** Free gaps (≥ minGap) between busy spans inside the window — "open water" you can still use. */
export function freeGaps(window: { from: number; to: number }, busy: Span[], minGap = 30): { start: number; end: number }[] {
  const sorted = [...busy].sort((a, b) => a.start - b.start)
  const gaps: { start: number; end: number }[] = []
  let cursor = window.from
  for (const b of sorted) {
    if (b.start - cursor >= minGap) gaps.push({ start: cursor, end: b.start })
    cursor = Math.max(cursor, b.end)
  }
  if (window.to - cursor >= minGap) gaps.push({ start: cursor, end: window.to })
  return gaps
}
