import { describe, expect, it } from 'vitest'
import { parseQuickAdd, QUICK_ADD_CONFIDENCE_THRESHOLD, toAsciiDigits } from './index'

// Monday 7 Dec 2026, 10:00 local
const NOW = new Date(2026, 11, 7, 10, 0)

describe('toAsciiDigits', () => {
  it('converts Bangla digits', () => expect(toAsciiDigits('৩টায় ৪৫')).toBe('3টায় 45'))
})

describe('parseQuickAdd', () => {
  it('Banglish: kal 3tay … 2h (bare 1–6 means afternoon)', () => {
    const r = parseQuickAdd('kal 3tay ABC Dental audit 2h', NOW)
    expect(r).toMatchObject({ date: '2026-12-08', start: '15:00', estimateMinutes: 120, title: 'ABC Dental audit' })
  })

  it('Banglish with time-of-day word: bikel 3tay → 15:00', () => {
    const r = parseQuickAdd('kal bikel 3tay ABC Dental audit', NOW)
    expect(r).toMatchObject({ date: '2026-12-08', start: '15:00', title: 'ABC Dental audit' })
  })

  it('Bangla script with Bangla digits', () => {
    const r = parseQuickAdd('কাল ৩টায় ABC Dental audit ২ ঘণ্টা', NOW)
    expect(r).toMatchObject({ date: '2026-12-08', start: '15:00', estimateMinutes: 120, title: 'ABC Dental audit' })
  })

  it('English: tomorrow 3:30pm physics ch 4 90m', () => {
    const r = parseQuickAdd('tomorrow 3:30pm physics ch 4 90m', NOW)
    expect(r).toMatchObject({ date: '2026-12-08', start: '15:30', estimateMinutes: 90, title: 'physics ch 4' })
  })

  it('aj rate 9:30 DSA 45 min → today 21:30', () => {
    const r = parseQuickAdd('aj rate 9:30 DSA 45 min', NOW)
    expect(r).toMatchObject({ date: '2026-12-07', start: '21:30', estimateMinutes: 45, title: 'DSA' })
  })

  it('porshu sokal 8tay robotics 1.5h', () => {
    const r = parseQuickAdd('porshu sokal 8tay robotics 1.5h', NOW)
    expect(r).toMatchObject({ date: '2026-12-09', start: '08:00', estimateMinutes: 90, title: 'robotics' })
  })

  it('weekday names go to the next occurrence, never today', () => {
    expect(parseQuickAdd('monday client call', NOW).date).toBe('2026-12-14')
    expect(parseQuickAdd('on fri 10am weekly report', NOW)).toMatchObject({ date: '2026-12-11', start: '10:00', title: 'weekly report' })
    expect(parseQuickAdd('শুক্রবার জুম্মা', NOW).date).toBe('2026-12-11')
  })

  it('24h time', () => {
    expect(parseQuickAdd('15:00 gym', NOW)).toMatchObject({ start: '15:00', title: 'gym' })
  })

  it('a plain title is still a confident task without date', () => {
    const r = parseQuickAdd('Read Atomic Habits chapter 3', NOW)
    expect(r.title).toBe('Read Atomic Habits chapter 3')
    expect(r.date).toBeUndefined()
    expect(r.confidence).toBeGreaterThanOrEqual(QUICK_ADD_CONFIDENCE_THRESHOLD)
  })

  it('low confidence for junk so the UI offers AI or asks', () => {
    expect(parseQuickAdd('', NOW).confidence).toBe(0)
    expect(parseQuickAdd('kal 3tay', NOW).confidence).toBeLessThan(QUICK_ADD_CONFIDENCE_THRESHOLD)
  })

  it('does not eat words that merely contain date words', () => {
    // "kalo" (black) and "ajker" (today's) must not be read as kal/aj
    expect(parseQuickAdd('kalo notebook kinte hobe', NOW).date).toBeUndefined()
    expect(parseQuickAdd('ajker plan review', NOW).date).toBeUndefined()
  })
})

describe('hour defaults', () => {
  it('bare 7–11 stay morning, 1–6 become afternoon, explicit am wins', () => {
    expect(parseQuickAdd('9tay class', NOW).start).toBe('09:00')
    expect(parseQuickAdd('5tay gym', NOW).start).toBe('17:00')
    expect(parseQuickAdd('5am run', NOW).start).toBe('05:00')
    expect(parseQuickAdd('sokal 5tay fajr', NOW).start).toBe('05:00')
  })
})
