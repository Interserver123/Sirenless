/** DEV ONLY: Goals board with sample data. #/_preview/goals (add ?draft for the review step, ?empty for first run) */
import { HashRouter } from 'react-router'
import type { Draft } from '../components/GoalDraft'
import { GoalsBoard } from '../pages/Goals'
import type { Area, GoalStatus, KeyResult } from '../lib/types'

const area = (id: string, name: string, color: string, weight: number) => ({ id, name, color, weight, sort: 0, archived: false, user_id: 'u' }) as unknown as Area
const AREAS = [area('p', 'Professional', '#f0a93b', 0.3), area('a', 'Academic', '#3bb8a9', 0.25), area('s', 'Skills', '#9a8cf2', 0.25), area('r', 'Reading', '#cdb78e', 0.1), area('h', 'Health', '#69c38a', 0.1)]
const goal = (id: string, area_id: string, title: string, level: string, start_date: string, end_date: string, progress: number, expected: number) =>
  ({ id, area_id, title, level, start_date, end_date, progress, expected, status: 'active', user_id: 'u', weight: 1 }) as unknown as GoalStatus
const GOALS = [
  goal('g1', 'p', 'Win 3 new local SEO clients for DigiPolli', 'half', '2026-10-01', '2027-03-31', 0.34, 0.36),
  goal('g2', 'p', 'Ship GBP audit SOP and template', 'month', '2026-11-15', '2026-12-15', 0.3, 0.57),
  goal('g3', 'a', 'Semester 1: CGPA 3.5 (all chapters covered)', 'half', '2026-09-01', '2027-02-28', 0.52, 0.48),
  goal('g4', 's', 'DSA in C++: 150 problems', 'half', '2026-10-01', '2027-03-31', 0.21, 0.36),
]
const kr = (id: string, goal_id: string, title: string, unit: string, s: number, t: number, c: number, auto = 'none') =>
  ({ id, goal_id, title, unit, start_value: s, target_value: t, current_value: c, auto_source: auto, user_id: 'u' }) as unknown as KeyResult
const KRS = [
  kr('k1', 'g1', 'Clients won', 'clients', 0, 3, 1, 'clients_won'),
  kr('k2', 'g1', 'Outreach messages sent', 'messages', 0, 120, 38),
  kr('k3', 'g2', 'Sections written', 'sections', 0, 6, 2),
  kr('k4', 'g3', 'Chapters finished', 'chapters', 0, 40, 21),
  kr('k5', 'g4', 'Problems solved', 'problems', 0, 150, 32),
]
const DRAFT: Draft = {
  warning: 'You describe ~5 focus hours on weekdays, but these goals need about 6.5. Robotics is the first thing to trim.',
  goals: [
    { area: 'Skills', level: 'half', title: 'Build 3 Arduino robotics projects', why: 'You said you want to start robotics; projects are a better measure than hours watched.', krs: [{ title: 'Projects finished', unit: 'projects', start: 0, target: 3 }, { title: 'Hands-on hours', unit: 'hours', start: 0, target: 60 }] },
    { area: 'Reading', level: 'month', title: 'Read 2 books on habits and focus', why: '', krs: [{ title: 'Books finished', unit: 'books', start: 0, target: 2 }] },
    { area: 'Health', level: 'month', title: 'Walk or run 4 times a week', why: 'Long desk hours with clients and study.', krs: [{ title: 'Sessions', unit: 'sessions', start: 0, target: 16 }] },
  ],
}

export function GoalsPreview() {
  const q = location.hash.split('?')[1] ?? ''
  const empty = q.includes('empty')
  return (
    <HashRouter>
      <main className="min-h-full p-4 md:p-8">
        <GoalsBoard areas={AREAS} goals={empty ? [] : GOALS} krs={empty ? [] : KRS} onChange={() => {}} draft={q.includes('draft') ? DRAFT : undefined} />
      </main>
    </HashRouter>
  )
}
