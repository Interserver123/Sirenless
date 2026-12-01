import { describe, expect, it } from 'vitest'
import { urgeGrid } from './UrgeMap'

describe('urgeGrid', () => {
  it('buckets by local weekday and 4-hour window, finds the peak and top targets', () => {
    const at = (y: number, mo: number, d: number, h: number) => new Date(y, mo, d, h).toISOString()
    const r = urgeGrid([
      { occurred_at: at(2026, 11, 7, 22), target: 'com.facebook.katana' }, // Monday 22h
      { occurred_at: at(2026, 11, 7, 23), target: 'com.facebook.katana' },
      { occurred_at: at(2026, 11, 8, 9), target: 'Discord.exe' }, // Tuesday 9h
    ])
    expect(r.total).toBe(3)
    expect(r.grid[1]![5]).toBe(2)
    expect(r.grid[2]![2]).toBe(1)
    expect(r.peak).toEqual({ day: 1, bucket: 5, n: 2 })
    expect(r.top[0]).toEqual(['facebook.katana', 2])
    expect(r.top[1]).toEqual(['Discord', 1])
  })
})
