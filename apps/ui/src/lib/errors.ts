import { Capacitor } from '@capacitor/core'
import { isDesktop } from './desktop'
import { supabase } from './supabase'

const APP_VERSION = '0.1.0'
let installed = false
let sentThisMinute = 0

function platform(): string {
  if (isDesktop()) return 'windows'
  const p = Capacitor.getPlatform()
  return p === 'web' ? 'browser' : p
}

/** Send an error to the owner's private client_errors table (RLS: own rows only). Never throws. */
export async function reportError(message: string, stack = ''): Promise<void> {
  if (sentThisMinute >= 10) return // a crash loop must not flood the database
  sentThisMinute++
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return
    await supabase.from('client_errors').insert({
      message: message.slice(0, 2000), stack: stack.slice(0, 8000), platform: platform(), app_version: APP_VERSION,
      route: typeof location !== 'undefined' ? location.hash.slice(0, 200) : '',
    })
  } catch {
    /* reporting must never break the app */
  }
}

export function installErrorReporting(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  setInterval(() => (sentThisMinute = 0), 60_000)
  window.addEventListener('error', (e) => void reportError(String(e.message || e.error), e.error?.stack ?? ''))
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    void reportError(r instanceof Error ? r.message : String(r), r instanceof Error ? (r.stack ?? '') : '')
  })
}
