import { describe, expect, it } from 'vitest'
import { dailyMinutes, goalEta, greeting, radarPoints, watchStreak } from './dashboard'

const T = '2026-12-10'

describe('dailyMinutes', () => {
  it('sums completed minutes per local day, oldest first', () => {
    const s = (d: number, m: number, status = 'completed') => ({ started_at: new Date(2026, 11, d, 10).toISOString(), actual_minutes: m, status })
    const r = dailyMinutes([s(10, 50), s(10, 25), s(9, 40), s(9, 60, 'broken')], T, 3)
    expect(r).toEqual([
      { date: '2026-12-08', minutes: 0 },
      { date: '2026-12-09', minutes: 40 },
      { date: '2026-12-10', minutes: 75 },
    ])
  })
})

describe('watchStreak', () => {
  it('counts back from today; an empty today does not break it', () => {
    expect(watchStreak([{ date: 'a', minutes: 30 }, { date: 'b', minutes: 60 }, { date: 'c', minutes: 0 }])).toBe(2)
    expect(watchStreak([{ date: 'a', minutes: 0 }, { date: 'b', minutes: 60 }, { date: 'c', minutes: 25 }])).toBe(2)
    expect(watchStreak([{ date: 'a', minutes: 60 }, { date: 'b', minutes: 10 }, { date: 'c', minutes: 0 }])).toBe(0)
  })
})

describe('goalEta', () => {
  it('extrapolates the current speed', () => {
    // started 10 days ago, 25% done → 40 days total → finishes 30 days from now
    expect(goalEta('2026-11-30', '2026-12-30', 0.25, T)).toEqual({ finish: '2027-01-09', lateDays: 10 })
  })
  it('on or ahead of time gives zero or negative late days', () => {
    expect(goalEta('2026-11-30', '2026-12-30', 0.5, T)!.lateDays).toBe(-10)
    expect(goalEta('2026-11-30', '2026-12-30', 1, T)).toEqual({ finish: T, lateDays: 0 })
  })
  it('null when no progress or not started', () => {
    expect(goalEta('2026-11-30', '2026-12-30', 0, T)).toBeNull()
    expect(goalEta('2026-12-20', '2026-12-30', 0.1, T)).toBeNull()
  })
})

describe('radarPoints / greeting', () => {
  it('first spoke points up', () => {
    expect(radarPoints([100, 0, 0, 0], 50, 50, 40).split(' ')[0]).toBe('50.0,10.0')
  })
  it('greets by hour', () => {
    expect(greeting(8)).toBe('Morning watch')
    expect(greeting(22)).toBe('Night watch')
  })
})
