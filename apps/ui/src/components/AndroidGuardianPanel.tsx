import { useEffect, useState } from 'react'
import { AndroidGuardian, type AndroidGuardianStatus, type SettingsPage } from '../lib/android'
import { supabase } from '../lib/supabase'
import { friendly, must } from '../lib/useLoad'
import { Button, ErrorText } from './ui'

const STEPS: { key: keyof AndroidGuardianStatus; page: SettingsPage; title: string; why: string }[] = [
  { key: 'notifications', page: 'notifications', title: 'Allow Sirenless notifications', why: 'Android needs a visible notification to keep Guardian running.' },
  { key: 'accessibility', page: 'accessibility', title: 'Turn on the Guardian blocker', why: 'Accessibility → Sirenless Guardian. Sends you home when a blocked app opens. It only sees which app is in front.' },
  { key: 'dnd', page: 'dnd', title: 'Allow Do Not Disturb control', why: 'During a session only SIM phone calls ring.' },
  { key: 'listener', page: 'listener', title: 'Allow notification access', why: 'Removes notifications from blocked apps during a session.' },
  { key: 'battery', page: 'battery', title: 'Exempt from battery optimisation', why: 'Stops Android from killing Guardian in the background.' },
]

/** Android setup: register this phone, then walk through the system permissions one by one. */
export function AndroidGuardianPanel({ onArmed }: { onArmed: () => void }) {
  const [st, setSt] = useState<AndroidGuardianStatus | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const tick = () => void AndroidGuardian.status().then(setSt).catch((e) => setErr(String(e)))
    tick()
    // permissions are granted in system Settings, so re-check when the user comes back
    const t = setInterval(tick, 2000)
    return () => clearInterval(t)
  }, [])

  async function arm() {
    setBusy(true)
    setErr(null)
    try {
      const reg = must(await supabase.rpc('register_device', { p_platform: 'android', p_name: 'Android phone' })) as unknown as { device_id: string; secret: string }
      setSt(await AndroidGuardian.configure({
        supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string,
        publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        deviceId: reg.device_id,
        deviceSecret: reg.secret,
      }))
      onArmed()
    } catch (x) {
      setErr(friendly(x instanceof Error ? x.message : String(x)))
    } finally {
      setBusy(false)
    }
  }

  if (!st) return <ErrorText msg={err} />
  const blockerOk = st.deviceOwner || st.accessibility
  const done = STEPS.filter((s) => st[s.key]).length

  return (
    <div className="surface space-y-5 rounded-[var(--radius-hero)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${st.configured && blockerOk ? 'bg-kelp' : 'bg-coral'}`} />
            <span className="font-medium">
              {!st.configured ? 'Guardian not armed on this phone' : blockerOk ? 'Guardian armed on this phone' : 'Armed, but the blocker is off'}
            </span>
          </div>
          <div className="text-xs text-mist">
            {done}/{STEPS.length} permissions · {st.deviceOwner ? 'Device Owner lock' : 'standard mode'}
            {st.sessionActive && ` · session on, ${st.blockedCount} apps blocked`}
          </div>
        </div>
        {!st.configured && (
          <Button variant="lantern" disabled={busy} onClick={() => void arm()}>{busy ? 'Arming…' : 'Arm Guardian on this phone'}</Button>
        )}
      </div>

      {st.configured && (
        <ol className="space-y-2">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] bg-deck p-3">
              <div className="min-w-0">
                <div className="text-sm">
                  <span className="mr-2 font-mono text-mist">{i + 1}</span>
                  {s.title}
                </div>
                <div className="mt-0.5 text-xs text-mist">{s.why}</div>
              </div>
              {st[s.key] ? (
                <span className="shrink-0 text-xs text-kelp">done</span>
              ) : (
                <Button variant="primary" className="shrink-0" onClick={() => void AndroidGuardian.openSettings({ which: s.page })}>Open</Button>
              )}
            </li>
          ))}
        </ol>
      )}

      {st.configured && !st.deviceOwner && (
        <details className="text-xs text-mist">
          <summary className="cursor-pointer text-foam">Strongest lock: Device Owner (optional)</summary>
          <div className="mt-2 space-y-2 leading-relaxed">
            <p>
              As Device Owner, Sirenless suspends blocked apps system-wide (they grey out and can't open), can't be uninstalled,
              and safe mode is disabled. Setup: back up the phone, temporarily remove all accounts (Settings → Accounts), enable
              USB debugging, connect to the laptop and run:
            </p>
            <code className="block overflow-x-auto rounded-[var(--radius-control)] bg-ink p-2 font-mono text-foam">{st.ownerCommand}</code>
            <p>
              Then add your accounts back. Be aware: once Sirenless is Device Owner, removing it needs a factory reset
              (an in-app "release" option comes in a later update). That's the point: it holds when you don't want it to.
            </p>
          </div>
        </details>
      )}
      <ErrorText msg={err} />
    </div>
  )
}
