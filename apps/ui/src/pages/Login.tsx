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
    else if (mode === 'up') setMsg('Account created. Check your email to confirm, then sign in.')
  }

  return (
    <div className="flex h-full items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-navy p-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sirenless</h1>
          <p className="text-sm text-mute">Bound to the mast. Deaf to the sirens.</p>
        </div>
        <input
          className="w-full rounded-lg border border-line bg-navy-2 px-3 py-2 outline-none focus:border-accent"
          type="email" placeholder="Email" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="w-full rounded-lg border border-line bg-navy-2 px-3 py-2 outline-none focus:border-accent"
          type="password" placeholder="Password" minLength={8} required
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
        <button disabled={busy} className="w-full rounded-lg bg-accent py-2 font-medium disabled:opacity-50">
          {busy ? '…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
        {msg && <p className="text-sm text-mute">{msg}</p>}
        <button type="button" className="text-sm text-accent" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'First time? Create account' : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  )
}
