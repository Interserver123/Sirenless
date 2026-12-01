import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, ErrorText, Input, Title } from '../components/ui'
import { ai, aiBudget, type Budget } from '../lib/ai'
import { today } from '../lib/dates'

type Msg = { role: 'user' | 'assistant'; content: string }
const KEY = 'sirenless.coach.history'

function loadHistory(): Msg[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Msg[]
  } catch {
    return []
  }
}

/** Strict, data-driven coach. Sees a compact summary of your goals, pace and sessions; never your raw data. */
export function Coach() {
  const [msgs, setMsgs] = useState<Msg[]>(loadHistory)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [budget, setBudget] = useState<Budget | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void aiBudget().then(setBudget).catch(() => setBudget(null))
  }, [msgs.length])
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(msgs.slice(-30)))
    } catch {
      /* storage unavailable */
    }
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs])

  async function send(e: FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content || busy) return
    const next = [...msgs, { role: 'user' as const, content }]
    setMsgs(next)
    setText('')
    setBusy(true)
    setErr(null)
    try {
      const r = await ai<{ reply: string }>('coach_chat', { messages: next.slice(-10), day: today() })
      setMsgs([...next, { role: 'assistant', content: r.reply }])
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex h-full max-w-3xl flex-col gap-4">
      <Title
        sub={
          <>
            Strict, data-first. It sees your pace, goals and sessions as a short summary, and can't unlock anything.
            {budget && <span className="ml-2 font-mono">AI this month: ${budget.spent.toFixed(3)} of ${budget.budget}</span>}
          </>
        }
      >
        Coach
      </Title>

      <div className="surface min-h-[300px] flex-1 space-y-4 overflow-y-auto rounded-[var(--radius-card)] p-4">
        {msgs.length === 0 && (
          <p className="text-sm text-mist">
            Ask anything about your day: "আজ কী আগে করবো?", "why is Academic behind?", "plan my evening, 3 hours".
          </p>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
            <div
              className={`inline-block max-w-[85%] whitespace-pre-wrap rounded-[var(--radius-control)] px-3.5 py-2 text-left text-sm leading-relaxed ${
                m.role === 'user' ? 'bg-deck text-foam' : 'border-l-2 border-tide pl-3 text-foam'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {busy && <div className="text-xs text-mist">Coach is reading your numbers…</div>}
        <div ref={end} />
      </div>

      <ErrorText msg={err} />
      <form onSubmit={send} className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Talk to your coach (Bangla / Banglish / English)" />
        <Button variant="lantern" disabled={busy || !text.trim()}>Send</Button>
      </form>
      {msgs.length > 0 && (
        <button className="self-start text-xs text-mist hover:text-foam" onClick={() => setMsgs([])}>Clear conversation</button>
      )}
    </section>
  )
}
