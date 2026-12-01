/** DEV ONLY: renders the dashboard with sample data (no login) for visual checks. Not included in production builds. */
import { HashRouter } from 'react-router'
import { DashboardView, type DashboardData } from '../components/DashboardView'
import { addDays, today } from '../lib/dates'

export function DashboardPreview() {
  const day = today()
  const scores = [48, 52, 50, 55, 58, 54, 60, 63, 61, 66, 64, 68, 70, 67, 71, 69, 72, 74, 70, 73, 76, 72, 75, 78, 74, 77, 79, 76, 80, 82]
  const sessions = Array.from({ length: 30 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (29 - i))
    d.setHours(10)
    return { started_at: d.toISOString(), actual_minutes: i === 29 ? 75 : i % 6 === 2 ? 0 : 60 + ((i * 37) % 90), status: 'completed' }
  })
  const d: DashboardData = {
    day,
    now: new Date(),
    overall: scores.map((s, i) => ({ snap_date: addDays(day, i - 29), score: s, penalty: i === 29 ? 3 : 0 })),
    areas: [
      { id: 'p', name: 'Professional', color: '#f0a93b', score: 84, pace: 1.08 },
      { id: 'a', name: 'Academic', color: '#3bb8a9', score: 61, pace: 0.74 },
      { id: 's', name: 'Skills', color: '#9a8cf2', score: 72, pace: 0.93 },
      { id: 'r', name: 'Reading', color: '#cdb78e', score: 90, pace: 1.2 },
      { id: 'h', name: 'Health', color: '#69c38a', score: 45, pace: 0.55 },
    ],
    goals: [
      { id: 'g1', title: 'Physics I: finish chapters 1–10', areaColor: '#3bb8a9', start: addDays(day, -20), end: addDays(day, 10), progress: 0.42, expected: 0.67 },
      { id: 'g2', title: '3 new Local SEO clients', areaColor: '#f0a93b', start: addDays(day, -40), end: addDays(day, 140), progress: 0.33, expected: 0.22 },
      { id: 'g3', title: 'DSA: 120 problems in C++', areaColor: '#9a8cf2', start: addDays(day, -15), end: addDays(day, 75), progress: 0.15, expected: 0.17 },
      { id: 'g4', title: 'Read 4 books', areaColor: '#cdb78e', start: addDays(day, -30), end: addDays(day, 60), progress: 0, expected: 0.33 },
    ],
    next: { taskId: 't1', title: 'Physics ch 4: Newton’s laws', start: '15:00:00', minutes: 90 },
    plannedToday: 240,
    sessions,
    urgesWeek: 14,
    brokenWeek: 1,
    coach: ['Health has had no focus session in 14 days.', '"GBP audit for ABC Dental" pushed 4×. Shrink it or drop it tonight.'],
  }
  return (
    <HashRouter>
      <main className="min-h-full p-4 md:p-8"><DashboardView d={d} /></main>
    </HashRouter>
  )
}
