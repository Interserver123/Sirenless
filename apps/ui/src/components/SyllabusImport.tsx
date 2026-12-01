import { useState } from 'react'
import { ai } from '../lib/ai'
import { uid } from '../lib/data'
import { supabase } from '../lib/supabase'
import { friendly, must } from '../lib/useLoad'
import { Button, ErrorText } from './ui'

type Item = { title: string; est_minutes: number }

/** "Topic | 90" per line → items. Free and deterministic. */
export function parseSyllabusLines(text: string): Item[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*?)(?:\s*[|,;–-]\s*(\d{1,3})\s*(?:m|min|mins)?)?$/i)
      const title = (m?.[1] ?? l).replace(/^[\d.)\s-]+/, '').trim()
      return { title, est_minutes: m?.[2] ? Number(m[2]) : 60 }
    })
    .filter((i) => i.title.length > 1)
}

const readAsDataUrl = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })

/**
 * Add syllabus topics: paste lines (free) or let AI read a PDF / messy text (cheap model, preview first).
 * Nothing is saved until you approve the list.
 */
export function SyllabusImport({ courseId, startSort, onDone }: { courseId: string; startSort: number; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<Item[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function fromAi(file?: File) {
    setBusy(true)
    setErr(null)
    try {
      const body: Record<string, unknown> = file ? { pdf: await readAsDataUrl(file), filename: file.name } : { text }
      const r = await ai<{ items: Item[] }>('syllabus_extract', body)
      setPreview(r.items)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!preview?.length) return
    try {
      const user_id = await uid()
      must(await supabase.from('syllabus_items').insert(preview.map((p, i) => ({
        user_id, course_id: courseId, title: p.title.slice(0, 200), est_minutes: Math.max(5, Math.round(p.est_minutes)), sort: startSort + i,
      }))))
      setPreview(null)
      setText('')
      setOpen(false)
      onDone()
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  if (!open) return <button className="text-xs text-tide hover:underline" onClick={() => setOpen(true)}>+ Add topics</button>

  return (
    <div className="space-y-2 rounded-[var(--radius-control)] bg-deck p-3">
      {preview ? (
        <>
          <div className="text-xs text-mist">{preview.length} topics, {preview.reduce((s, p) => s + p.est_minutes, 0)} min total. Check before saving:</div>
          <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
            {preview.map((p, i) => <li key={i} className="flex justify-between gap-2"><span>{p.title}</span><span className="font-mono text-xs text-mist">{p.est_minutes}m</span></li>)}
          </ul>
          <div className="flex gap-2">
            <Button variant="lantern" onClick={() => void save()}>Save topics</Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>Back</Button>
          </div>
        </>
      ) : (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder={'One topic per line, optional minutes:\nKinematics | 90\nNewton\'s laws | 120'}
            className="w-full rounded-[var(--radius-control)] border border-rope-strong/60 bg-hull p-2 text-sm text-foam outline-none focus:border-tide"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={!text.trim()} onClick={() => setPreview(parseSyllabusLines(text))}>Preview (free)</Button>
            <Button variant="ghost" disabled={busy || !text.trim()} onClick={() => void fromAi()}>Clean up with AI</Button>
            <label className="cursor-pointer text-xs text-tide hover:underline">
              {busy ? 'Reading…' : 'Read a syllabus PDF with AI'}
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void fromAi(f) }} />
            </label>
            <button className="ml-auto text-xs text-mist" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </>
      )}
      <ErrorText msg={err} />
    </div>
  )
}
