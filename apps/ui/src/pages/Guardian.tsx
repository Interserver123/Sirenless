import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Empty, ErrorText, Field, Input, Select, Title } from '../components/ui'
import { uid } from '../lib/data'
import { AndroidGuardianPanel } from '../components/AndroidGuardianPanel'
import { UrgeMap } from '../components/UrgeMap'
import { ANDROID_RECOMMENDED, isAndroid } from '../lib/android'
import { guardianInstall, guardianStatus, isDesktop, type GuardianStatus } from '../lib/desktop'
import { supabase } from '../lib/supabase'
import { friendly, must, useLoad } from '../lib/useLoad'

/** Recommended blocklist: blocked only during focus sessions (scope "session"). */
const RECOMMENDED: { kind: 'domain' | 'process'; value: string }[] = [
  { kind: 'domain', value: 'youtube.com' },
  { kind: 'domain', value: 'facebook.com' },
  { kind: 'domain', value: 'instagram.com' },
  { kind: 'domain', value: 'tiktok.com' },
  { kind: 'domain', value: 'x.com' },
  { kind: 'domain', value: 'twitter.com' },
  { kind: 'domain', value: 'reddit.com' },
  { kind: 'domain', value: 'netflix.com' },
  { kind: 'domain', value: 'web.whatsapp.com' },
  { kind: 'domain', value: 'messenger.com' },
  { kind: 'process', value: 'WhatsApp.exe' },
  { kind: 'process', value: 'Telegram.exe' },
  { kind: 'process', value: 'Discord.exe' },
  { kind: 'process', value: 'Messenger.exe' },
  // other browsers would bypass the Chrome/Edge policy, so they're closed during sessions
  { kind: 'process', value: 'firefox.exe' },
  { kind: 'process', value: 'opera.exe' },
  { kind: 'process', value: 'brave.exe' },
  { kind: 'process', value: 'vivaldi.exe' },
]

const DEVICE_KEY = 'sirenless.guardian.device'
const hoursUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000))

export function Guardian() {
  const { data, error, reload } = useLoad(async () => {
    const [rules, devices] = await Promise.all([
      supabase.from('block_rules').select('*').order('created_at').then(must),
      supabase.from('devices').select('id, name, platform, last_seen_at, revoked').eq('platform', 'windows').then(must),
    ])
    return { rules, devices }
  })
  const [status, setStatus] = useState<GuardianStatus>('unknown')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const tick = () => void guardianStatus().then(setStatus).catch(() => setStatus('unknown'))
    tick()
    const t = setInterval(tick, 5000)
    return () => clearInterval(t)
  }, [])

  if (error) return <ErrorText msg={error} />
  if (!data) return <Empty>Loading…</Empty>

  const now = Date.now()
  const live = data.rules.filter((r) => new Date(r.active_from).getTime() <= now && (!r.active_until || new Date(r.active_until).getTime() > now))
  const thisDevice = typeof localStorage !== 'undefined' ? localStorage.getItem(DEVICE_KEY) : null
  const device = data.devices.find((d) => d.id === thisDevice)
  const lastSeen = device?.last_seen_at ? Math.round((now - new Date(device.last_seen_at).getTime()) / 1000) : null

  async function arm() {
    setBusy(true)
    setErr(null)
    try {
      const reg = must(await supabase.rpc("register_device", { p_platform: "windows", p_name: "Windows PC" })) as unknown as { device_id: string; secret: string }
      await guardianInstall({
        supabase_url: import.meta.env.VITE_SUPABASE_URL as string,
        publishable_key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        device_id: reg.device_id,
        device_secret: reg.secret,
      })
      localStorage.setItem(DEVICE_KEY, reg.device_id)
      setStatus(await guardianStatus())
      void reload()
    } catch (x) {
      setErr(friendly(x instanceof Error ? x.message : String(x)))
    } finally {
      setBusy(false)
    }
  }

  async function addRecommended() {
    if (busy) return // a double tap used to insert the list twice
    setBusy(true)
    setErr(null)
    try {
      // re-read from the server so a stale list can't cause duplicates
      const current = must(await supabase.from('block_rules').select('kind, value, active_until'))
      const have = new Set(
        current.filter((r) => !r.active_until || new Date(r.active_until).getTime() > Date.now()).map((r) => `${r.kind}:${r.value.toLowerCase()}`),
      )
      const list = isAndroid()
        ? ANDROID_RECOMMENDED.map((value) => ({ kind: 'app' as const, value, platform: 'android' as const }))
        : RECOMMENDED.map((r) => ({ ...r, platform: null }))
      const rows = list.filter((r) => !have.has(`${r.kind}:${r.value.toLowerCase()}`))
      if (rows.length === 0) return
      const user_id = await uid()
      must(await supabase.from('block_rules').insert(rows.map((r) => ({ ...r, user_id, scope: 'session' as const }))))
      void reload()
    } catch (x) {
      setErr(friendly((x as Error).message))
    } finally {
      setBusy(false)
    }
  }

  const outdated = status === 'outdated'
  const armed = status === 'running'
  return (
    <section className="space-y-6">
      <Title sub={isAndroid() ? "Blocks apps on this phone during focus sessions. Only phone calls ring. Rules can't be weakened in the moment." : "Blocks apps and sites on this PC during focus sessions. Rules can't be weakened in the moment."}>Guardian</Title>

      {isAndroid() ? <AndroidGuardianPanel onArmed={reload} /> : (
      <div className="surface rounded-[var(--radius-hero)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm">
              <span className={`h-2 w-2 rounded-full ${armed ? 'bg-kelp' : status === 'unavailable' ? 'bg-mist' : 'bg-coral'}`} />
              <span className="font-medium">
                {armed ? 'Guardian armed on this PC' : outdated ? 'Guardian is running an older build: update it' : status === 'not_installed' ? 'Guardian not installed' : status === 'unavailable' ? 'Open the desktop app to arm Guardian' : `Guardian ${status}`}
              </span>
            </div>
            <div className="text-xs text-mist">
              {live.length} active rule{live.length === 1 ? '' : 's'}
              {lastSeen != null && ` · last heartbeat ${lastSeen < 120 ? `${lastSeen}s` : `${Math.round(lastSeen / 60)} min`} ago`}
            </div>
          </div>
          {isDesktop() && (
            <Button variant={armed ? 'ghost' : 'lantern'} disabled={busy} onClick={() => void arm()}>
              {busy ? 'Waiting for Windows approval…' : outdated ? 'Update Guardian' : armed ? 'Reinstall Guardian' : 'Arm Guardian on this PC'}
            </Button>
          )}
        </div>
        {!armed && isDesktop() && (
          <p className="mt-4 text-xs leading-relaxed text-mist">
            Windows will ask for administrator approval once. Guardian runs as a system service, restarts itself if it's killed,
            and keeps blocking even when this window is closed. Stopping it during a session is logged as tampering.
          </p>
        )}
        <ErrorText msg={err} />
      </div>
      )}
      {isAndroid() && <ErrorText msg={err} />}

      <UrgeMap />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-2xl">Block rules</h3>
          <Button variant="ghost" disabled={busy} onClick={() => void addRecommended()}>Add recommended blocklist</Button>
        </div>
        <NewRule onDone={reload} onError={setErr} />
        {data.rules.length === 0 && <Empty>No rules yet. Start with the recommended blocklist.</Empty>}
        <div className="grid gap-2 sm:grid-cols-2">
          {data.rules.map((r) => {
            const pending = new Date(r.active_from).getTime() > now
            const retiring = r.active_until && new Date(r.active_until).getTime() > now
            const retired = r.active_until && new Date(r.active_until).getTime() <= now
            if (retired) return null
            return (
              <Card key={r.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm">{r.value}</div>
                  <div className="text-xs text-mist">
                    {r.kind === 'domain' ? 'site' : r.platform === 'android' ? 'android app' : 'pc app'} · {r.scope === 'session' ? 'during focus' : r.scope}
                    {pending && ` · starts in ${hoursUntil(r.active_from)} h`}
                    {retiring && <span className="text-coral"> · unblocks in {hoursUntil(r.active_until!)} h</span>}
                  </div>
                </div>
                {!retiring && <RetireButton id={r.id} onDone={reload} onError={setErr} />}
              </Card>
            )
          })}
        </div>
        <p className="text-xs text-mist">
          New rules apply immediately. Removing a rule takes 24 hours, and nothing can change during a focus session.
          Decide while you're calm; the rules hold when you're not.
        </p>
      </div>
    </section>
  )
}

function NewRule({ onDone, onError }: { onDone: () => void; onError: (m: string) => void }) {
  type Kind = 'domain' | 'process' | 'app'
  const [kind, setKind] = useState<Kind>(isAndroid() ? 'app' : 'domain')
  const [value, setValue] = useState('')
  const [scope, setScope] = useState<'session' | 'always'>('session')
  async function add(e: FormEvent) {
    e.preventDefault()
    try {
      must(await supabase.from('block_rules').insert({ user_id: await uid(), kind, value: value.trim(), scope, platform: kind === 'app' ? 'android' : null }))
      setValue('')
      onDone()
    } catch (x) {
      onError(friendly((x as Error).message))
    }
  }
  return (
    <form onSubmit={add} className="grid gap-2 sm:grid-cols-[140px_1fr_160px_auto]">
      <Field label="Type">
        <Select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          <option value="domain">Website (PC)</option>
          <option value="process">PC app (.exe)</option>
          <option value="app">Android app</option>
        </Select>
      </Field>
      <Field label={kind === 'domain' ? 'Domain' : kind === 'app' ? 'Package name' : 'Program name'}>
        <Input required value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === 'domain' ? 'linkedin.com' : kind === 'app' ? 'com.linkedin.android' : 'Spotify.exe'} />
      </Field>
      <Field label="When">
        <Select value={scope} onChange={(e) => setScope(e.target.value as 'session' | 'always')}>
          <option value="session">During focus sessions</option>
          <option value="always">Always</option>
        </Select>
      </Field>
      <div className="flex items-end"><Button>Add rule</Button></div>
    </form>
  )
}

function RetireButton({ id, onDone, onError }: { id: string; onDone: () => void; onError: (m: string) => void }) {
  async function retire() {
    try {
      const at = new Date(Date.now() + 24 * 3_600_000 + 60_000).toISOString()
      must(await supabase.from('block_rules').update({ active_until: at }).eq('id', id))
      onDone()
    } catch (x) {
      onError(friendly((x as Error).message))
    }
  }
  return <button onClick={() => void retire()} className="shrink-0 text-xs text-mist hover:text-coral">Remove (24 h)</button>
}
