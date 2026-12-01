import { parseQuickAdd, QUICK_ADD_CONFIDENCE_THRESHOLD, type QuickAddResult } from '@sirenless/parser'
import { useMemo, useState, type FormEvent } from 'react'
import { ai } from '../lib/ai'
import { uid } from '../lib/data'
import { writeOrQueue } from '../lib/offline'
import type { Area } from '../lib/types'
import { friendly } from '../lib/useLoad'
import { Button, ErrorText, Input, Select } from './ui'

/**
 * One-line add: "kal bikel 3tay ABC Dental audit 2h". Parsed locally for free;
 * the AI fallback is offered only when the parser isn't confident.
 */
export function QuickAdd({ areas, day, onAdded }: { areas: Area[]; day: string; onAdded: () => void }) {
  const [text, setText] = useState('')
  const [area, setArea] = useState(areas[0]?.id ?? '')
  const [aiResult, setAiResult] = useState<QuickAddResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const local = useMemo(() => parseQuickAdd(text), [text])
  const r = aiResult ?? local
  const unsure = text.trim() !== '' && !aiResult && local.confidence < QUICK_ADD_CONFIDENCE_THRESHOLD

  async function askAi() {
    setBusy(true)
    setErr(null)
    try {
      const { proposal } = await ai<{ proposal: { title: string; date: string | null; start: string | null; estimateMinutes: number | null } }>('quick_add', { text, day })
      setAiResult({
        title: proposal.title, date: proposal.date ?? undefined, start: proposal.start ?? undefined,
        estimateMinutes: proposal.estimateMinutes ?? undefined, confidence: 1,
      })
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!r.title || r.confidence < QUICK_ADD_CONFIDENCE_THRESHOLD) return
    setErr(null)
    try {
      const res = await writeOrQueue({ kind: 'insert', table: 'tasks', row: {
        user_id: await uid(), area_id: area, title: r.title, kind: 'one_off', requires_focus: true,
        scheduled_date: r.date ?? day, scheduled_start: r.start ?? null, estimate_minutes: r.estimateMinutes ?? 60,
        pinned: r.start != null, // an explicit time is a manual placement
      } })
      if (res === 'queued') setErr('Saved offline. It will sync when you are back online.')
      setText('')
      setAiResult(null)
      onAdded()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  return (
    <form onSubmit={add} className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => { setText(e.target.value); setAiResult(null) }}
          placeholder='Quick add: "kal bikel 3tay ABC Dental audit 2h"'
        />
        <Select value={area} onChange={(e) => setArea(e.target.value)} className="max-w-36">
          {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <Button disabled={!r.title || r.confidence < QUICK_ADD_CONFIDENCE_THRESHOLD}>Add</Button>
      </div>
      {text.trim() && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-mist">
          {r.title && <span className="text-foam">“{r.title}”</span>}
          <span className="font-mono">{r.date ?? day}</span>
          {r.start && <span className="font-mono">{r.start}</span>}
          <span className="font-mono">{r.estimateMinutes ?? 60} min</span>
          {aiResult && <span className="text-tide">read by AI</span>}
          {unsure && (
            <button type="button" disabled={busy} onClick={() => void askAi()} className="text-tide hover:underline">
              {busy ? 'asking…' : 'Not sure. Ask AI (≈$0.0001)'}
            </button>
          )}
        </div>
      )}
      <ErrorText msg={err} />
    </form>
  )
}
