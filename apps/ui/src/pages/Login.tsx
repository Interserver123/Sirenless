import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

// Email + password: works inside a desktop/mobile app without browser redirects.
export function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) setMsg(error.message)
    else if (mode === 'up') setMsg('Account created. Confirm the email, then sign in.')
  }

  const field =
    'w-full rounded-[var(--radius-control)] border border-rope-strong/60 bg-deck px-3.5 py-2.5 text-foam placeholder:text-mist/70 outline-none focus:border-tide'

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden p-4">
      {/* the horizon: a single hairline across the sea */}
      <div className="pointer-events-none absolute inset-x-0 top-[62%] h-px bg-gradient-to-r from-transparent via-foam/15 to-transparent" />
      <form onSubmit={submit} className="relative w-full max-w-sm space-y-5">
        <div className="space-y-2 pb-2">
          <svg viewBox="0 0 512 512" className="h-10 w-10" aria-hidden>
            <path d="M256 92v272" stroke="#ede6da" strokeWidth="28" strokeLinecap="round" />
            <path d="M274 120c70 40 108 110 108 200H274z" fill="#f0a93b" />
            <path d="M104 400c50-26 102-26 152 0s102 26 152 0" fill="none" stroke="#3bb8a9" strokeWidth="22" strokeLinecap="round" />
          </svg>
          <h1 className="font-serif text-5xl leading-none tracking-tight">Sirenless</h1>
          <p className="text-sm text-mist">Bound to the mast. Deaf to the sirens.</p>
        </div>
        <input className={field} type="email" placeholder="Email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input
          className={field} type="password" placeholder="Password" minLength={8} required
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
        <button disabled={busy} className="lantern-glow w-full rounded-[var(--radius-control)] bg-lantern py-2.5 font-medium text-ink disabled:opacity-50">
          {busy ? '…' : mode === 'in' ? 'Take the helm' : 'Create account'}
        </button>
        {msg && <p className="text-sm text-mist">{msg}</p>}
        <button type="button" className="text-sm text-tide" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'First time? Create an account' : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  )
}
