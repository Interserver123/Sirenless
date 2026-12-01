import { describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }))
vi.mock('./desktop', () => ({ isDesktop: () => false }))

const { computeReminders, DEFAULT_REMINDERS, rid } = await import('./reminders')

describe('computeReminders', () => {
  const day = '2026-12-07'
  const tomorrow = '2026-12-08'

  it('morning, night, focus lead and habit cues, only in the future, sorted', () => {
    const now = new Date(2026, 11, 7, 8, 0) // 08:00, after this morning's check-in
    const r = computeReminders(
      DEFAULT_REMINDERS, day, tomorrow, now,
      [{ task_id: 't1', start: '15:00:00', title: 'Physics ch 4' }],
      [{ id: 'h1', title: '20 min DSA', cue_time: '21:00:00', two_min_version: 'open one problem' }],
    )
    expect(r.map((x) => [x.title, x.at.getHours(), x.at.getMinutes()])).toEqual([
      ['Focus in 5 min', 14, 55],
      ['20 min DSA', 21, 0],
      ['Night watch', 22, 0],
      ['Morning check-in', 7, 0], // tomorrow
    ])
    expect(r[1]!.body).toContain('two-minute version')
  })

  it('nothing when disabled; habits can be switched off', () => {
    const now = new Date(2026, 11, 7, 6, 0)
    expect(computeReminders({ ...DEFAULT_REMINDERS, enabled: false }, day, tomorrow, now, [], [])).toEqual([])
    const noHabits = computeReminders({ ...DEFAULT_REMINDERS, habits: false }, day, tomorrow, now, [], [
      { id: 'h1', title: 'x', cue_time: '09:00', two_min_version: '' },
    ])
    expect(noHabits.some((x) => x.title === 'x')).toBe(false)
  })

  it('ids are stable positive ints', () => {
    expect(rid('morning:2026-12-07')).toBe(rid('morning:2026-12-07'))
    expect(rid('a')).not.toBe(rid('b'))
    expect(rid('anything')).toBeGreaterThanOrEqual(0)
  })
})
