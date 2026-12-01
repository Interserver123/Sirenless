/** DEV ONLY: Today view with sample data. #/_preview/today */
import { HashRouter } from 'react-router'
import { TodayView, type TodayData } from '../components/TodayView'
import { QuickAdd } from '../components/QuickAdd'
import { today } from '../lib/dates'

export function TodayPreview() {
  const nowMin = 14 * 60 + 32
  const d: TodayData = {
    day: today(),
    nowMin,
    dayStart: 7 * 60,
    dayEnd: 23 * 60,
    budget: 288,
    locked: true,
    focusedToday: 95,
    fixed: [{ title: 'ICT-1101 Physics class', start: 9 * 60, end: 10 * 60 + 30 }],
    items: [
      { id: 'a', title: 'DSA: 3 problems (arrays)', areaName: 'Skills', areaColor: '#9a8cf2', start: 7 * 60 + 30, minutes: 50, requiresFocus: true, have: 52, need: 40, repeating: true, overdueSince: null, rescheduled: 0 },
      { id: 'b', title: 'GBP audit for ABC Dental', areaName: 'Professional', areaColor: '#f0a93b', start: 11 * 60, minutes: 90, requiresFocus: true, have: 43, need: 72, repeating: false, overdueSince: null, rescheduled: 1 },
      { id: 'c', title: 'Client call: Dubai clinic', areaName: 'Professional', areaColor: '#f0a93b', start: 11 * 60 + 30, minutes: 30, requiresFocus: false, have: 0, need: 25, repeating: false, overdueSince: null, rescheduled: 0 },
      { id: 'd', title: 'Physics ch 4: Newton’s laws', areaName: 'Academic', areaColor: '#3bb8a9', start: 15 * 60, minutes: 90, requiresFocus: true, have: 0, need: 72, repeating: false, overdueSince: null, rescheduled: 0 },
      { id: 'e', title: 'Robotics: Arduino servo basics', areaName: 'Skills', areaColor: '#9a8cf2', start: 19 * 60, minutes: 60, requiresFocus: true, have: 0, need: 48, repeating: true, overdueSince: null, rescheduled: 0 },
      { id: 'f', title: 'Read Atomic Habits ch 5', areaName: 'Reading', areaColor: '#cdb78e', start: null, minutes: 30, requiresFocus: true, have: 0, need: 25, repeating: false, overdueSince: null, rescheduled: 0 },
      { id: 'g', title: 'Write SOP for keyword research', areaName: 'Professional', areaColor: '#f0a93b', start: null, minutes: 60, requiresFocus: true, have: 10, need: 48, repeating: false, overdueSince: '2026-11-29', rescheduled: 4 },
    ],
    done: [{ id: 'x', title: 'Morning run 20 min', areaColor: '#69c38a' }],
  }
  return (
    <HashRouter>
      <main className="min-h-full p-4 md:p-8">
        <TodayView d={d} onFocus={() => {}} onDone={() => {}} header={<QuickAdd areas={[]} day={d.day} onAdded={() => {}} />} />
      </main>
    </HashRouter>
  )
}
