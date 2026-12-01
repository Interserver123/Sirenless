import { describe, expect, it } from 'vitest'
import { cleanStreak, consecutiveMisses, identityVotes, strip, weekAdherence, type Log } from './habits'

const T = '2026-12-10'

describe('consecutiveMisses (never miss twice)', () => {
  it('0 when yesterday was done', () => {
    expect(consecutiveMisses([{ log_date: '2026-12-09', status: 'done' }], T, 7, '2026-12-01')).toBe(0)
  })
  it('counts unlogged days back to the last show-up', () => {
    expect(consecutiveMisses([{ log_date: '2026-12-07', status: 'done' }], T, 7, '2026-12-01')).toBe(2)
  })
  it('the two-minute version counts as showing up', () => {
    expect(consecutiveMisses([{ log_date: '2026-12-09', status: 'minimal' }], T, 7, '2026-12-01')).toBe(0)
  })
  it('today counts only if explicitly missed', () => {
    const logs: Log[] = [{ log_date: '2026-12-09', status: 'done' }, { log_date: T, status: 'missed' }]
    expect(consecutiveMisses(logs, T, 7, '2026-12-01')).toBe(1)
  })
  it('stops at the creation date', () => {
    expect(consecutiveMisses([], T, 7, '2026-12-09')).toBe(1)
  })
  it('ignores non-daily habits', () => {
    expect(consecutiveMisses([], T, 3, '2026-11-01')).toBe(0)
  })
})

describe('identity votes, streaks, adherence', () => {
  const logs: Log[] = [
    { log_date: '2026-12-08', status: 'done' },
    { log_date: '2026-12-09', status: 'minimal' },
    { log_date: '2026-12-10', status: 'missed' },
  ]
  it('votes = done + minimal', () => expect(identityVotes(logs)).toBe(2))
  it('clean streak since last relapse', () => {
    expect(cleanStreak([{ log_date: '2026-12-05', status: 'relapse' }], T, '2026-11-01')).toBe(5)
    expect(cleanStreak([], T, '2026-12-08')).toBe(3)
  })
  it('7-day strip oldest first', () => {
    const s = strip(logs, T)
    expect(s).toHaveLength(7)
    expect(s[0]!.date).toBe('2026-12-04')
    expect(s[6]).toEqual({ date: T, status: 'missed' })
  })
  it('weekly adherence vs target', () => {
    expect(weekAdherence(logs, T, 3)).toBeCloseTo(0.5)
  })
})
