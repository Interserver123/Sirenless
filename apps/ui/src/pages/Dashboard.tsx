import { DashboardView, type DashboardData } from '../components/DashboardView'
import { Empty, ErrorText } from '../components/ui'
import { loadAreas, loadGoals } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { maybe, must, useLoad } from '../lib/useLoad'

export function Dashboard() {
  const day = today()
  const { data, error } = useLoad(async (): Promise<DashboardData> => {
    // Scores are computed only in SQL. The client just asks for a fresh snapshot of today.
    must(await supabase.rpc('compute_my_score', { p_date: day }))
    const since30 = addDays(day, -29)
    const since14 = addDays(day, -13)
    const since7 = addDays(day, -6)
    const [snaps, areas, goals, stuck, sessions, plan, todayTasks, urges] = await Promise.all([
      supabase.from('score_snapshots').select('snap_date, area_id, score, pace, penalty, alignment').gte('snap_date', since30).order('snap_date').then(must),
      loadAreas(),
      loadGoals(),
      supabase.from('tasks').select('title, reschedule_count').gt('reschedule_count', 3).in('status', ['todo', 'scheduled', 'in_progress']).then(must),
      supabase.from('focus_sessions').select('status, started_at, actual_minutes, tasks(area_id)').gte('started_at', since30).then(must),
      supabase.from('day_plans').select('items').eq('plan_date', day).maybeSingle().then(maybe),
      supabase.from('tasks').select('id, title, estimate_minutes, scheduled_start, requires_focus, status, kind').eq('scheduled_date', day).in('status', ['todo', 'scheduled', 'in_progress']).then(must),
      supabase.from('urge_events').select('id', { count: 'exact', head: true }).gte('occurred_at', since7),
    ])

    const todayArea = new Map(snaps.filter((s) => s.snap_date === day && s.area_id).map((s) => [s.area_id!, s]))
    const areaColor = new Map(areas.map((a) => [a.id, a.color]))

    // the next stroke: first planned focus block still ahead, else the first open focus task
    const items = (plan?.items as { task_id: string; start: string; minutes: number; title?: string }[] | undefined) ?? []
    const nowHHMM = new Date().toTimeString().slice(0, 5)
    const upcoming = items.filter((i) => i.start >= nowHHMM).sort((a, b) => a.start.localeCompare(b.start))
    const openFocus = todayTasks.filter((t) => t.requires_focus)
    const firstPlan = upcoming.find((i) => openFocus.some((t) => t.id === i.task_id)) ?? upcoming[0]
    const next = firstPlan
      ? { taskId: firstPlan.task_id, title: firstPlan.title ?? openFocus.find((t) => t.id === firstPlan.task_id)?.title ?? 'Planned focus', start: firstPlan.start, minutes: firstPlan.minutes }
      : openFocus[0]
        ? { taskId: openFocus[0].id, title: openFocus[0].title, start: openFocus[0].scheduled_start, minutes: openFocus[0].estimate_minutes ?? 60 }
        : null
    const plannedToday = items.length ? items.reduce((s, i) => s + i.minutes, 0) : todayTasks.reduce((s, t) => s + (t.estimate_minutes ?? 0), 0)

    // coach warnings (deterministic, zero AI)
    const recent = sessions.filter((s) => s.started_at.slice(0, 10) >= since14 && s.status === 'completed')
    const active = new Set(recent.map((s) => (s.tasks as { area_id: string } | null)?.area_id).filter(Boolean))
    const coach: string[] = []
    for (const s of todayArea.values()) {
      if (s.alignment != null && Number(s.alignment) < 0.4) {
        coach.push(`${areas.find((x) => x.id === s.area_id)?.name}: only ${Math.round(Number(s.alignment) * 100)}% of focus went to goal work. Busy is not progress.`)
      }
    }
    for (const a of areas) if (!active.has(a.id)) coach.push(`${a.name} has had no focus session in 14 days.`)
    for (const t of stuck) coach.push(`"${t.title}" pushed ${t.reschedule_count}×. Shrink it or drop it tonight.`)

    return {
      day,
      now: new Date(),
      overall: snaps.filter((s) => s.area_id === null).map((s) => ({ snap_date: s.snap_date, score: s.score == null ? null : Number(s.score), penalty: Number(s.penalty) })),
      areas: areas.map((a) => {
        const s = todayArea.get(a.id)
        return { id: a.id, name: a.name, color: a.color, score: s?.score == null ? null : Number(s.score), pace: s?.pace == null ? null : Number(s.pace) }
      }),
      goals: goals
        .filter((g) => g.status === 'active' && g.id)
        .map((g) => ({
          id: g.id!, title: g.title ?? '', areaColor: areaColor.get(g.area_id ?? '') ?? 'var(--color-mist)',
          start: g.start_date!, end: g.end_date!, progress: Number(g.progress ?? 0), expected: Number(g.expected ?? 0),
        })),
      next,
      plannedToday,
      sessions: sessions.map((s) => ({ started_at: s.started_at, actual_minutes: s.actual_minutes, status: s.status })),
      urgesWeek: urges.count ?? 0,
      brokenWeek: sessions.filter((s) => (s.status === 'broken' || s.status === 'tampered') && s.started_at.slice(0, 10) >= since7).length,
      coach,
    }
  }, [day])

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Taking a bearing…</Empty>
  return <DashboardView d={data} />
}
