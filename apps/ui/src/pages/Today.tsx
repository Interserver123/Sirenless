import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Phase 0: proves the app ↔ Supabase link (auth + RLS + read). Phase 1 replaces this with the real Today view. */
export function Today() {
  const [status, setStatus] = useState<'checking' | 'ok' | string>('checking')

  useEffect(() => {
    supabase
      .from('ai_model_routes')
      .select('task_key', { count: 'exact', head: true })
      .then(({ count, error }) => setStatus(error ? error.message : `ok:${count ?? 0}`))
  }, [])

  const ok = status.startsWith('ok')
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Today</h2>
      <div className="rounded-xl border border-line bg-navy p-4 text-sm">
        <span className={ok ? 'text-ok' : status === 'checking' ? 'text-mute' : 'text-risk'}>●</span>{' '}
        {status === 'checking' ? 'Checking database…' : ok ? `Connected to Sirenless DB (${status.slice(3)} AI routes visible)` : `DB error: ${status}`}
      </div>
      <p className="text-sm text-mute">Tasks, focus sessions and the nightly review arrive in Phase 1.</p>
    </section>
  )
}
