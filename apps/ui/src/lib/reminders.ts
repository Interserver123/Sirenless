/**
 * Reminders: computed here (pure, tested), delivered by the platform:
 *  - Android: Capacitor Local Notifications (fire even when the app is closed)
 *  - Windows: Tauri notifications while the app is running
 *  - Browser (dev): Web Notifications
 */
import { Capacitor } from '@capacitor/core'
import { isDesktop } from './desktop'

export interface ReminderSettings {
  enabled: boolean
  morning: string // HH:MM — check-in
  night: string // HH:MM — review + plan tomorrow
  focusLeadMinutes: number // before each planned focus block
  habits: boolean // at each habit's cue time
}

export const DEFAULT_REMINDERS: ReminderSettings = { enabled: true, morning: '07:00', night: '22:00', focusLeadMinutes: 5, habits: true }

export interface Reminder {
  id: number
  at: Date
  title: string
  body: string
}

const at = (day: string, hhmm: string, minusMinutes = 0) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const [h, mi] = hhmm.split(':').map(Number) as [number, number]
  return new Date(y, m - 1, d, h, mi - minusMinutes)
}

/** Stable small int id from a string (Android needs int ids). */
export function rid(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

/** Everything that should fire from `now` until the end of `day`, plus tomorrow's morning check-in. */
export function computeReminders(
  s: ReminderSettings,
  day: string,
  tomorrow: string,
  now: Date,
  planItems: { task_id: string; start: string; title?: string }[],
  habits: { id: string; title: string; cue_time: string | null; two_min_version: string }[],
): Reminder[] {
  if (!s.enabled) return []
  const out: Reminder[] = [
    { id: rid(`morning:${day}`), at: at(day, s.morning), title: 'Morning check-in', body: 'Anything changed today? Check the plan before the day starts.' },
    { id: rid(`night:${day}`), at: at(day, s.night), title: 'Night watch', body: 'Five minutes: review today, decide unfinished tasks, lock tomorrow.' },
    { id: rid(`morning:${tomorrow}`), at: at(tomorrow, s.morning), title: 'Morning check-in', body: 'Anything changed today? Check the plan before the day starts.' },
  ]
  for (const p of planItems) {
    if (!p.start) continue
    out.push({
      id: rid(`focus:${day}:${p.task_id}:${p.start}`),
      at: at(day, p.start.slice(0, 5), s.focusLeadMinutes),
      title: `Focus in ${s.focusLeadMinutes} min`,
      body: `${p.title ?? 'Planned focus block'} at ${p.start.slice(0, 5)}. Clear the desk.`,
    })
  }
  if (s.habits) {
    for (const h of habits) {
      if (!h.cue_time) continue
      out.push({
        id: rid(`habit:${day}:${h.id}`),
        at: at(day, h.cue_time.slice(0, 5)),
        title: h.title,
        body: h.two_min_version ? `At least the two-minute version: ${h.two_min_version}` : 'Now is the time you chose.',
      })
    }
  }
  return out.filter((r) => r.at.getTime() > now.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime())
}

// ───────────────────────── delivery ─────────────────────────
const timers: ReturnType<typeof setTimeout>[] = []

export async function deliver(reminders: Reminder[]): Promise<void> {
  if (Capacitor.getPlatform() === 'android') {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted' && (await LocalNotifications.requestPermissions()).display !== 'granted') return
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
    if (reminders.length) {
      await LocalNotifications.schedule({
        notifications: reminders.map((r) => ({ id: r.id, title: r.title, body: r.body, schedule: { at: r.at, allowWhileIdle: true } })),
      })
    }
    return
  }
  // desktop (Tauri) / browser: timers while the app is open
  timers.splice(0).forEach(clearTimeout)
  let send: (title: string, body: string) => void
  if (isDesktop()) {
    const n = await import('@tauri-apps/plugin-notification')
    if (!(await n.isPermissionGranted()) && (await n.requestPermission()) !== 'granted') return
    send = (title, body) => n.sendNotification({ title, body })
  } else if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'default') await Notification.requestPermission()
    if (Notification.permission !== 'granted') return
    send = (title, body) => new Notification(title, { body })
  } else {
    return
  }
  const now = Date.now()
  for (const r of reminders) {
    const ms = r.at.getTime() - now
    if (ms > 0 && ms < 2 ** 31 - 1) timers.push(setTimeout(() => send(r.title, r.body), ms))
  }
}
