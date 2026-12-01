import { useState } from 'react'
import { ai } from '../lib/ai'
import { uid } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Area } from '../lib/types'
import { friendly, must } from '../lib/useLoad'
import { Button, Card, ErrorText } from './ui'

interface DraftKr { title: string; unit: string; start: number; target: number }
interface DraftGoal { area: string; level: 'half' | 'month'; title: string; why?: string; krs: DraftKr[] }

/**
 * Onboarding / planning: describe your life in your own words; the deep model drafts goals + key results.
 * Nothing is saved until you tick what you want and approve.
 */
export function GoalDraft({ areas, onDone }: { areas: Area[]; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<{ goals: DraftGoal[]; warning?: string | null } | null>(null)
  const [keep, setKeep] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function ask() {
    setBusy(true)
    setErr(null)
    try {
      const r = await ai<{ proposal: { goals: DraftGoal[]; warning?: string | null } }>('goal_draft', { description: text, day: today() })
      const goals = (r.proposal.goals ?? []).filter((g) => g?.title && Array.isArray(g.krs))
      setDraft({ goals, warning: r.proposal.warning })
      setKeep(new Set(goals.map((_, i) => i)))
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    if (!draft) return
    setBusy(true)
    setErr(null)
    try {
      const user_id = await uid()
      const start = today()
      for (const [i, g] of draft.goals.entries()) {
        if (!keep.has(i)) continue
        const area = areas.find((a) => a.name.toLowerCase() === g.area.toLowerCase()) ?? areas[0]
        if (!area) continue
        const goal = must(await supabase.from('goals').insert({
          user_id, area_id: area.id, level: g.level === 'month' ? 'month' : 'half', title: g.title.slice(0, 200),
          description: g.why ?? '', start_date: start, end_date: addDays(start, g.level === 'month' ? 30 : 182), created_by: 'ai',
        }).select('id').single())
        const krs = g.krs.filter((k) => Number(k.target) !== Number(k.start))
        if (krs.length) {
          must(await supabase.from('key_results').insert(krs.map((k) => ({
            user_id, goal_id: goal.id, title: k.title.slice(0, 200), unit: k.unit ?? '', start_value: Number(k.start) || 0, target_value: Number(k.target),
          }))))
        }
      }
      setDraft(null)
      setText('')
      setOpen(false)
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <Button variant="ghost" onClick={() => setOpen(true)}>Draft goals with AI</Button>

  return (
    <Card className="w-full space-y-3">
      {!draft ? (
        <>
          <p className="text-sm text-mist">
            Describe the next 6 months in your own words (Bangla or English): what you're studying, your clients, what you want to learn,
            how many hours you really have. Be honest about time; the draft is checked against it.
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="ICT 1st year, CGPA target 3.5. DigiPolli: 4 SEO clients, want 3 more by June. Learning DSA in C++ and want to start robotics (Arduino). ~5 focus hours on weekdays…"
            className="w-full rounded-[var(--radius-control)] border border-rope-strong/60 bg-deck p-3 text-sm text-foam outline-none focus:border-tide"
          />
          <div className="flex gap-2">
            <Button variant="lantern" disabled={busy || text.trim().length < 40} onClick={() => void ask()}>{busy ? 'Drafting… (≈$0.02)' : 'Draft my goals'}</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </>
      ) : (
        <>
          {draft.warning && <p className="text-sm text-coral">{draft.warning}</p>}
          <div className="space-y-2">
            {draft.goals.map((g, i) => (
              <label key={i} className="flex cursor-pointer gap-3 rounded-[var(--radius-control)] bg-deck p-3">
                <input
                  type="checkbox"
                  checked={keep.has(i)}
                  onChange={(e) => setKeep((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n })}
                />
                <div className="min-w-0 space-y-1 text-sm">
                  <div className="font-medium">{g.title} <span className="text-xs text-mist">· {g.area} · {g.level === 'month' ? '1 month' : '6 months'}</span></div>
                  {g.why && <div className="text-xs text-mist">{g.why}</div>}
                  <ul className="text-xs">
                    {g.krs.map((k, j) => <li key={j}>→ {k.title}: <span className="font-mono">{k.start} → {k.target} {k.unit}</span></li>)}
                  </ul>
                </div>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="lantern" disabled={busy || keep.size === 0} onClick={() => void approve()}>Add {keep.size} goal{keep.size === 1 ? '' : 's'}</Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>Back</Button>
          </div>
        </>
      )}
      <ErrorText msg={err} />
    </Card>
  )
}
