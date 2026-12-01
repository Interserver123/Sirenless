import { useEffect, useState } from 'react'
import { ai } from '../lib/ai'
import { uid } from '../lib/data'
import { addDays, today } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { Area } from '../lib/types'
import { friendly, must } from '../lib/useLoad'
import { appendText } from '../lib/voice'
import { Button, ErrorText } from './ui'
import { VoiceButton } from './VoiceButton'

export interface DraftKr { title: string; unit: string; start: number; target: number }
export interface DraftGoal { area: string; level: 'half' | 'month'; title: string; why?: string; krs: DraftKr[] }
export interface Draft { goals: DraftGoal[]; warning?: string | null }

const TEXT_KEY = 'sirenless.goalDraftText'
const MIN_CHARS = 40

/**
 * "Chart the course": say or type the next months in your own words (Bangla, Banglish, English, messy is fine).
 * The deep model drafts goals + key results; you edit anything, tick what you want, and only then is it saved.
 */
export function GoalDraft({ areas, onDone, startOpen, initialDraft }: { areas: Area[]; onDone: () => void; startOpen: boolean; initialDraft?: Draft }) {
  const [open, setOpen] = useState(startOpen || !!initialDraft)
  const [text, setText] = useState(() => {
    try { return localStorage.getItem(TEXT_KEY) ?? '' } catch { return '' }
  })
  const [draft, setDraft] = useState<Draft | null>(initialDraft ?? null)
  const [keep, setKeep] = useState<Set<number>>(new Set(initialDraft?.goals.map((_, i) => i) ?? []))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // the description survives a crash or an accidental close; cleared once goals are added
  useEffect(() => {
    try { localStorage.setItem(TEXT_KEY, text) } catch { /* private mode */ }
  }, [text])

  async function ask() {
    setBusy(true)
    setErr(null)
    try {
      const r = await ai<{ proposal: Draft }>('goal_draft', { description: text, day: today() })
      const goals = (r.proposal.goals ?? []).filter((g) => g?.title && Array.isArray(g.krs))
      if (!goals.length) throw new Error('The draft came back empty. Add a little more detail (what, by when, hours per day) and try again.')
      setDraft({ goals, warning: r.proposal.warning })
      setKeep(new Set(goals.map((_, i) => i)))
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const edit = (i: number, patch: Partial<DraftGoal>) =>
    setDraft((d) => d && { ...d, goals: d.goals.map((g, j) => (j === i ? { ...g, ...patch } : g)) })
  const editKr = (i: number, k: number, patch: Partial<DraftKr>) =>
    setDraft((d) => d && { ...d, goals: d.goals.map((g, j) => (j === i ? { ...g, krs: g.krs.map((r, m) => (m === k ? { ...r, ...patch } : r)) } : g)) })

  async function approve() {
    if (!draft) return
    setBusy(true)
    setErr(null)
    try {
      const user_id = await uid()
      const start = today()
      for (const [i, g] of draft.goals.entries()) {
        if (!keep.has(i) || !g.title.trim()) continue
        const area = areas.find((a) => a.name.toLowerCase() === g.area.toLowerCase()) ?? areas[0]
        if (!area) continue
        const goal = must(await supabase.from('goals').insert({
          user_id, area_id: area.id, level: g.level === 'month' ? 'month' : 'half', title: g.title.trim().slice(0, 200),
          description: g.why ?? '', start_date: start, end_date: addDays(start, g.level === 'month' ? 30 : 182), created_by: 'ai',
        }).select('id').single())
        const krs = g.krs.filter((k) => k.title.trim() && Number.isFinite(Number(k.target)) && Number(k.target) !== Number(k.start))
        if (krs.length) {
          must(await supabase.from('key_results').insert(krs.map((k) => ({
            user_id, goal_id: goal.id, title: k.title.trim().slice(0, 200), unit: k.unit ?? '', start_value: Number(k.start) || 0, target_value: Number(k.target),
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

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="surface group flex w-full items-center gap-4 rounded-[var(--radius-card)] px-5 py-4 text-left transition-colors hover:bg-deck"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-rope-strong/60 text-mist group-hover:border-tide group-hover:text-tide">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
        </span>
        <span className="min-w-0">
          <span className="block text-sm text-foam">Chart new goals</span>
          <span className="block text-xs text-mist">Say it in Bangla or English. Messy is fine. Nothing is saved until you approve.</span>
        </span>
      </button>
    )
  }

  const chosen = draft ? draft.goals.filter((_, i) => keep.has(i)) : []
  const krCount = chosen.reduce((n, g) => n + g.krs.length, 0)
  const areaColor = (name: string) => areas.find((a) => a.name.toLowerCase() === name.toLowerCase())?.color ?? 'var(--color-mist)'

  return (
    <div className="surface rounded-[var(--radius-hero)] p-5 sm:p-7">
      <Steps step={draft ? 2 : 1} />

      {!draft ? (
        <div className="mt-5 space-y-4">
          <div>
            <h3 className="font-serif text-3xl leading-tight tracking-tight">Chart the course</h3>
            <p className="mt-1.5 max-w-2xl text-sm text-mist">
              Talk about the next six months the way you'd tell a friend: studies, clients, what you want to learn, how many hours you really have.
              Bangla, Banglish or English, in any order. The draft is checked against your hours.
            </p>
          </div>
          <div className="rounded-[var(--radius-control)] border border-rope-strong/60 bg-deck focus-within:border-tide">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              lang="bn"
              placeholder="এই বছর ICT 1st year, CGPA 3.5 চাই। DigiPolli-তে 4টা SEO client, June-এর মধ্যে আরও 3টা। C++ দিয়ে DSA শিখছি, Arduino robotics শুরু করতে চাই। Weekday-তে ~5 ঘণ্টা focus দিতে পারি…"
              className="block w-full resize-y rounded-t-[var(--radius-control)] bg-transparent p-4 text-[15px] leading-relaxed text-foam outline-none placeholder:text-mist/60"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rope px-3 py-2.5">
              <VoiceButton disabled={busy} onText={(t) => setText((p) => appendText(p, t))} onError={setErr} />
              <span className={`font-mono text-[11px] ${text.trim().length < MIN_CHARS ? 'text-mist' : 'text-kelp'}`}>
                {text.trim().length < MIN_CHARS ? `${MIN_CHARS - text.trim().length} more characters` : `${text.trim().length} chars · ready`}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="lantern" disabled={busy || text.trim().length < MIN_CHARS} onClick={() => void ask()}>
              {busy ? 'Drafting…' : 'Draft my goals'}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <span className="text-[11px] text-mist">≈ $0.02 per draft · your text is kept if you close this</span>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-serif text-3xl leading-tight tracking-tight">The draft</h3>
              <p className="mt-1 text-sm text-mist">Edit anything. Untick what you don't want. Only ticked goals are added.</p>
            </div>
            <div className="font-mono text-xs text-mist">{chosen.length} goals · {krCount} key results</div>
          </div>

          {draft.warning && (
            <div className="rounded-[var(--radius-control)] border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-coral">
              <span className="font-medium">Overcommitment check: </span>{draft.warning}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {draft.goals.map((g, i) => {
              const on = keep.has(i)
              return (
                <div
                  key={i}
                  className={`relative overflow-hidden rounded-[var(--radius-control)] border bg-deck/60 p-4 pl-5 transition-opacity ${on ? 'border-rope-strong/50' : 'border-rope opacity-45'}`}
                >
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: areaColor(g.area) }} />
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={on ? 'Keep this goal' : 'Skip this goal'}
                      onClick={() => setKeep((s) => { const n = new Set(s); if (on) n.delete(i); else n.add(i); return n })}
                      className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] ${on ? 'border-tide bg-tide text-ink' : 'border-rope-strong text-transparent'}`}
                    >✓</button>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        value={g.title}
                        onChange={(e) => edit(i, { title: e.target.value })}
                        className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[15px] font-medium text-foam outline-none hover:border-rope focus:border-tide"
                      />
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <select
                          value={g.area}
                          onChange={(e) => edit(i, { area: e.target.value })}
                          className="rounded-full border border-rope bg-transparent px-2 py-0.5 text-mist outline-none focus:border-tide"
                        >
                          {areas.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
                          {!areas.some((a) => a.name.toLowerCase() === g.area.toLowerCase()) && <option value={g.area}>{g.area}</option>}
                        </select>
                        <div className="flex overflow-hidden rounded-full border border-rope">
                          {(['month', 'half'] as const).map((l) => (
                            <button key={l} type="button" onClick={() => edit(i, { level: l })} className={`px-2 py-0.5 ${g.level === l ? 'bg-hull text-foam' : 'text-mist'}`}>
                              {l === 'month' ? '1 month' : '6 months'}
                            </button>
                          ))}
                        </div>
                      </div>
                      {g.why && <p className="px-1 text-xs leading-relaxed text-mist">{g.why}</p>}
                      <div className="space-y-1.5 pt-1">
                        {g.krs.map((k, j) => (
                          <div key={j} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-hull/70 px-2.5 py-1.5">
                            <input
                              value={k.title}
                              onChange={(e) => editKr(i, j, { title: e.target.value })}
                              className="min-w-0 flex-1 basis-full bg-transparent text-xs text-foam outline-none sm:basis-0"
                            />
                            <div className="flex items-center gap-1 font-mono text-[11px] text-mist">
                              <NumIn value={k.start} onChange={(v) => editKr(i, j, { start: v })} />
                              <span>→</span>
                              <NumIn value={k.target} onChange={(v) => editKr(i, j, { target: v })} strong />
                              <input
                                value={k.unit}
                                onChange={(e) => editKr(i, j, { unit: e.target.value })}
                                className="w-16 bg-transparent text-mist outline-none"
                                aria-label="unit"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-rope pt-4">
            <Button variant="lantern" disabled={busy || chosen.length === 0} onClick={() => void approve()}>
              {busy ? 'Adding…' : `Approve & add ${chosen.length} goal${chosen.length === 1 ? '' : 's'}`}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Back to my words</Button>
            <Button variant="ghost" disabled={busy || text.trim().length < MIN_CHARS} onClick={() => void ask()}>Redraft</Button>
          </div>
        </div>
      )}
      <div className="mt-3"><ErrorText msg={err} /></div>
    </div>
  )
}

function Steps({ step }: { step: 1 | 2 }) {
  const items = ['Say it', 'Review the draft', 'Approve']
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tracking-[0.14em] uppercase">
      {items.map((s, i) => {
        const n = i + 1
        const state = n < step ? 'done' : n === step ? 'now' : 'later'
        return (
          <li key={s} className="flex items-center gap-2">
            <span className={`grid h-5 w-5 place-items-center rounded-full border font-mono text-[10px] ${
              state === 'now' ? 'border-tide text-tide' : state === 'done' ? 'border-kelp/60 bg-kelp/15 text-kelp' : 'border-rope text-mist'
            }`}>{state === 'done' ? '✓' : n}</span>
            <span className={state === 'now' ? 'text-foam' : 'text-mist'}>{s}</span>
            {n < items.length && <span className="h-px w-6 bg-rope" />}
          </li>
        )
      })}
    </ol>
  )
}

function NumIn({ value, onChange, strong }: { value: number; onChange: (v: number) => void; strong?: boolean }) {
  return (
    <input
      type="number"
      step="any"
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`w-14 rounded border border-transparent bg-transparent px-1 text-right outline-none hover:border-rope focus:border-tide ${strong ? 'text-foam' : ''}`}
    />
  )
}
