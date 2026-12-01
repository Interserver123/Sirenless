import { useEffect, useState } from 'react'
import { Button, Card, Empty, ErrorText, Field, Input, Title } from '../components/ui'
import { aiBudget, type Budget } from '../lib/ai'
import { onQueueChange, pendingCount } from '../lib/offline'
import { loadSettings, saveSettings, type AppSettings } from '../lib/settings'
import { supabase } from '../lib/supabase'
import { must, useLoad } from '../lib/useLoad'

const pct = (x: number) => Math.round(x * 100)

export function Settings() {
  const { data, error } = useLoad(async () => {
    const [settings, errors] = await Promise.all([
      loadSettings(),
      supabase.from('client_errors').select('at, platform, route, message').order('at', { ascending: false }).limit(8).then(must),
    ])
    return { settings, errors }
  })
  const [s, setS] = useState<AppSettings | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [budget, setBudget] = useState<Budget | null>(null)
  const [pending, setPending] = useState(pendingCount())

  useEffect(() => { if (data) setS(data.settings) }, [data])
  useEffect(() => { void aiBudget().then(setBudget).catch(() => null) }, [])
  useEffect(() => onQueueChange(setPending), [])

  if (error) return <ErrorText msg={error} />
  if (!data || !s) return <Empty>Loading…</Empty>
  const sum = s.w_pace + s.w_execution + s.w_consistency

  async function save() {
    setErr(null)
    setMsg(null)
    try {
      await saveSettings(s!)
      setMsg('Saved. Scores use the new weights from the next recompute; reminders were rescheduled.')
    } catch (x) {
      setErr((x as Error).message)
    }
  }
  const setW = (k: 'w_pace' | 'w_execution' | 'w_consistency', v: number) => setS({ ...s, [k]: Math.max(0, Math.min(1, v / 100)) })
  const setR = (patch: Partial<AppSettings['reminders']>) => setS({ ...s, reminders: { ...s.reminders, ...patch } })

  return (
    <section className="max-w-3xl space-y-6">
      <Title sub="Tune after 2–3 weeks of real data, not before.">Settings</Title>

      <Card className="space-y-3">
        <h3 className="font-serif text-2xl">Score weights</h3>
        <p className="text-xs text-mist">How each area score is built. Pace (are you where you should be?) should stay the largest part.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`Pace ${pct(s.w_pace)}%`}><input type="range" min="0" max="100" value={pct(s.w_pace)} onChange={(e) => setW('w_pace', +e.target.value)} className="w-full accent-[var(--color-tide)]" /></Field>
          <Field label={`Execution ${pct(s.w_execution)}%`}><input type="range" min="0" max="100" value={pct(s.w_execution)} onChange={(e) => setW('w_execution', +e.target.value)} className="w-full accent-[var(--color-tide)]" /></Field>
          <Field label={`Consistency ${pct(s.w_consistency)}%`}><input type="range" min="0" max="100" value={pct(s.w_consistency)} onChange={(e) => setW('w_consistency', +e.target.value)} className="w-full accent-[var(--color-tide)]" /></Field>
        </div>
        <div className={`text-xs ${Math.abs(sum - 1) > 0.001 ? 'text-coral' : 'text-mist'}`}>Total {pct(sum)}% (must be 100%)</div>
      </Card>

      <Card className="space-y-3">
        <h3 className="font-serif text-2xl">Reminders</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.reminders.enabled} onChange={(e) => setR({ enabled: e.target.checked })} /> Reminders on this account
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Morning check-in"><Input type="time" value={s.reminders.morning} onChange={(e) => setR({ morning: e.target.value })} /></Field>
          <Field label="Night review"><Input type="time" value={s.reminders.night} onChange={(e) => setR({ night: e.target.value })} /></Field>
          <Field label="Before focus blocks (min)"><Input type="number" min="0" max="60" value={s.reminders.focusLeadMinutes} onChange={(e) => setR({ focusLeadMinutes: Number(e.target.value) })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.reminders.habits} onChange={(e) => setR({ habits: e.target.checked })} /> Remind me at each habit's cue time
        </label>
        <p className="text-xs text-mist">On the phone reminders fire even when Sirenless is closed. On Windows they fire while the app is running.</p>
      </Card>

      <Card className="space-y-3">
        <h3 className="font-serif text-2xl">AI budget</h3>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Monthly cap (USD)"><Input type="number" min="1" max="200" value={s.ai_budget_usd} onChange={(e) => setS({ ...s, ai_budget_usd: Number(e.target.value) })} className="max-w-32" /></Field>
          {budget && <span className="pb-2 font-mono text-sm text-mist">this month: ${budget.spent.toFixed(3)}</span>}
        </div>
        <p className="text-xs text-mist">When the cap is reached, AI features pause until next month. Everything else keeps working.</p>
      </Card>

      <div className="flex items-center gap-3">
        <Button variant="lantern" onClick={() => void save()}>Save settings</Button>
        {msg && <span className="text-sm text-kelp">{msg}</span>}
      </div>
      <ErrorText msg={err} />

      <Card className="space-y-2">
        <h3 className="font-serif text-2xl">System</h3>
        <div className="text-sm">Offline changes waiting to sync: <span className="font-mono">{pending}</span></div>
        <div className="text-xs text-mist">Recent app errors (only you can see these):</div>
        {data.errors.length === 0 ? (
          <Empty>None.</Empty>
        ) : (
          <ul className="space-y-1 text-xs">
            {data.errors.map((e, i) => (
              <li key={i} className="font-mono text-mist">{e.at.slice(0, 16).replace('T', ' ')} · {e.platform} · {e.route} · <span className="text-coral">{e.message}</span></li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  )
}
