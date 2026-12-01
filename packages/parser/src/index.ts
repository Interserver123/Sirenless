/**
 * @sirenless/parser — deterministic quick-add parser (zero AI cost).
 * Understands English, Banglish and Bangla:
 *   "kal 3tay ABC Dental audit 2h"     "কাল ৩টায় ABC Dental audit"
 *   "tomorrow 3:30pm physics ch 4 90m" "aj rate 9:30 DSA 45 min"   "porshu bikel robotics ২ ঘণ্টা"
 * Only when confidence < QUICK_ADD_CONFIDENCE_THRESHOLD does the UI offer the AI fallback.
 */

export interface QuickAddResult {
  title: string
  date?: string // YYYY-MM-DD
  start?: string // HH:MM
  estimateMinutes?: number
  /** 0..1 — below threshold the UI asks the AI fallback or the user */
  confidence: number
}

export const QUICK_ADD_CONFIDENCE_THRESHOLD = 0.7

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'
export const toAsciiDigits = (s: string): string => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, robibar: 0, রবিবার: 0,
  mon: 1, monday: 1, sombar: 1, সোমবার: 1,
  tue: 2, tuesday: 2, mongolbar: 2, মঙ্গলবার: 2,
  wed: 3, wednesday: 3, budhbar: 3, বুধবার: 3,
  thu: 4, thursday: 4, brihospotibar: 4, বৃহস্পতিবার: 4,
  fri: 5, friday: 5, shukrobar: 5, শুক্রবার: 5,
  sat: 6, saturday: 6, shonibar: 6, শনিবার: 6,
}

/** Words that move a bare hour (1–11) into the afternoon/evening. */
const PM_WORDS = /\b(pm|dupur|bikal|bikel|bikale|sondha|sondhya|sondhay|rat|raat|rate|raate|evening|night|afternoon)\b|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত/i
const AM_WORDS = /\b(am|sokal|shokal|sokale|morning)\b|সকাল/i

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(base: Date, n: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
}

/**
 * Parse a one-line task. `now` is injectable for tests (local time).
 * Never throws; returns confidence 0 for empty input.
 */
export function parseQuickAdd(input: string, now: Date = new Date()): QuickAddResult {
  let s = ` ${toAsciiDigits(input).replace(/\s+/g, ' ').trim()} `
  if (s.trim() === '') return { title: '', confidence: 0 }
  const out: QuickAddResult = { title: '', confidence: 0 }
  let signals = 0
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re)
    if (m) {
      fn(m)
      s = s.replace(m[0], ' ')
      signals++
    }
  }

  // ── duration: 2h, 1.5 hr, 90m, 45 min, ২ ঘণ্টা, ৪৫ মিনিট
  take(/\s(\d+(?:\.\d+)?)\s?(h|hr|hrs|hour|hours|ghonta|ghanta|ঘণ্টা|ঘন্টা)(?=\s)/i, (m) => {
    out.estimateMinutes = Math.round(parseFloat(m[1]!) * 60)
  })
  if (out.estimateMinutes == null) {
    take(/\s(\d+)\s?(m|min|mins|minute|minutes|minit|মিনিট)(?=\s)/i, (m) => {
      out.estimateMinutes = parseInt(m[1]!, 10)
    })
  }

  // ── date words
  take(/\s(today|aj|aaj|ajke|আজ|আজকে)(?=\s)/i, () => (out.date = iso(now)))
  if (!out.date) take(/\s(tomorrow|tmr|tmrw|kal|kaal|kalke|কাল|কালকে|আগামীকাল)(?=\s)/i, () => (out.date = iso(addDays(now, 1))))
  if (!out.date) take(/\s(porshu|parshu|poroshu|পরশু|day after tomorrow)(?=\s)/i, () => (out.date = iso(addDays(now, 2))))
  if (!out.date) {
    const names = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join('|')
    take(new RegExp(`\\s(?:on\\s)?(${names})(?=\\s)`, 'i'), (m) => {
      const target = WEEKDAYS[m[1]!.toLowerCase()] ?? WEEKDAYS[m[1]!]!
      const diff = (target - now.getDay() + 7) % 7 || 7 // next occurrence, never today
      out.date = iso(addDays(now, diff))
    })
  }

  // ── time: 3pm, 3:30 pm, 15:00, 3tay/3 tay/৩টায়/৩টা, "at 9"
  const pmHint = PM_WORDS.test(s)
  const amHint = AM_WORDS.test(s)
  let hour: number | null = null
  let minute = 0
  take(/\s(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (m) => {
    hour = parseInt(m[1]!, 10) % 12 + (m[3]!.toLowerCase() === 'pm' ? 12 : 0)
    minute = m[2] ? parseInt(m[2], 10) : 0
  })
  if (hour == null) {
    take(/\s(\d{1,2}):(\d{2})(?=\s)/, (m) => {
      hour = parseInt(m[1]!, 10)
      minute = parseInt(m[2]!, 10)
    })
  }
  if (hour == null) {
    take(/\s(?:at\s)?(\d{1,2})\s?(tay|ta|tar|টায়|টা|টার)(?=\s)/i, (m) => {
      hour = parseInt(m[1]!, 10)
    })
  }
  if (hour == null) {
    take(/\sat\s(\d{1,2})(?=\s)/i, (m) => {
      hour = parseInt(m[1]!, 10)
    })
  }
  if (hour != null) {
    let h: number = hour
    // "3tay" with no hint means 3 in the afternoon, not 3 at night: bare 1–6 default to PM
    const barePm = h >= 1 && h <= 6 && !amHint && !/am/i.test(input)
    if (h >= 1 && h <= 11 && ((pmHint && !amHint) || barePm)) h += 12
    if (h < 24 && minute < 60) out.start = `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  }
  // strip the time-of-day words now that they've been used
  s = s.replace(new RegExp(PM_WORDS.source, 'gi'), ' ').replace(new RegExp(AM_WORDS.source, 'gi'), ' ')

  out.title = s.replace(/\s+/g, ' ').replace(/^[\s,:\-–]+|[\s,:\-–]+$/g, '').trim()
  // A clean title with no parsed signals is still a valid task (just undated).
  if (out.title.length >= 3) out.confidence = signals > 0 ? 0.9 : 0.75
  else out.confidence = out.title.length > 0 ? 0.4 : 0.2
  return out
}
