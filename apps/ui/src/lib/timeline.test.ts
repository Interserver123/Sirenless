import { describe, expect, it } from 'vitest'
import { dayWindow, freeGaps, layoutLanes, toHHMM, toMin } from './timeline'

describe('time helpers', () => {
  it('round-trips', () => {
    expect(toMin('09:30')).toBe(570)
    expect(toHHMM(570)).toBe('09:30')
  })
})

describe('layoutLanes', () => {
  it('non-overlapping items use the full width', () => {
    const r = layoutLanes([{ id: 'a', start: 540, end: 600 }, { id: 'b', start: 600, end: 660 }])
    expect(r.map((p) => [p.id, p.lane, p.lanes])).toEqual([['a', 0, 1], ['b', 0, 1]])
  })
  it('overlaps sit side by side and share the lane count', () => {
    const r = layoutLanes([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 570, end: 600 },
      { id: 'c', start: 610, end: 640 }, // overlaps a only → can reuse lane 1
      { id: 'd', start: 700, end: 760 },
    ])
    const by = Object.fromEntries(r.map((p) => [p.id, [p.lane, p.lanes]]))
    expect(by).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] })
  })
})

describe('dayWindow / freeGaps', () => {
  it('stretches the window to include outliers, rounded to hours', () => {
    expect(dayWindow(420, 1380, [{ id: 'x', start: 380, end: 400 }])).toEqual({ from: 360, to: 1380 })
  })
  it('finds open water between busy blocks', () => {
    const g = freeGaps({ from: 480, to: 720 }, [{ id: 'a', start: 540, end: 600 }, { id: 'b', start: 610, end: 700 }])
    expect(g).toEqual([{ start: 480, end: 540 }])
  })
})
