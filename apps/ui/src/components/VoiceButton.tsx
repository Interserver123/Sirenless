import { useEffect, useRef, useState } from 'react'
import { listenAndroid, MAX_RECORD_SECONDS, startRecording, voiceMode, type Recording } from '../lib/voice'

export type VoiceLang = 'bn-BD' | 'en-US'

/**
 * Mic control for voice typing. Android: one tap opens the phone's recognizer (Bangla by default).
 * Desktop: tap to record, tap again to stop; the clip is transcribed and appended.
 */
export function VoiceButton({ onText, onError, disabled }: { onText: (t: string) => void; onError: (m: string) => void; disabled?: boolean }) {
  const mode = voiceMode()
  const [lang, setLang] = useState<VoiceLang>(() => {
    try { return (localStorage.getItem('sirenless.voiceLang') as VoiceLang) || 'bn-BD' } catch { return 'bn-BD' }
  })
  const [state, setState] = useState<'idle' | 'listening' | 'writing'>('idle')
  const [secs, setSecs] = useState(0)
  const [level, setLevel] = useState(0)
  const rec = useRef<Recording | null>(null)

  useEffect(() => () => rec.current?.cancel(), [])
  useEffect(() => {
    if (state !== 'listening' || mode !== 'record') return
    const t0 = Date.now()
    let raf = 0
    const tick = () => {
      setSecs(Math.floor((Date.now() - t0) / 1000))
      if (rec.current) setLevel(rec.current.level())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state, mode])

  function pickLang(l: VoiceLang) {
    setLang(l)
    try { localStorage.setItem('sirenless.voiceLang', l) } catch { /* private mode */ }
  }

  async function stop() {
    const r = rec.current
    if (!r) return
    rec.current = null
    setState('writing')
    try {
      onText(await r.stop())
    } catch (e) {
      onError(`Couldn't transcribe: ${(e as Error).message}`)
    } finally {
      setState('idle')
    }
  }

  async function press() {
    if (state === 'writing') return
    if (mode === 'android') {
      setState('listening')
      try { onText(await listenAndroid(lang)) } catch (e) { onError((e as Error).message) } finally { setState('idle') }
      return
    }
    if (state === 'listening') return void stop()
    try {
      rec.current = await startRecording(() => void stop())
      setSecs(0)
      setState('listening')
    } catch (e) {
      const name = (e as DOMException).name
      onError(name === 'NotAllowedError' ? 'Microphone access was refused. Allow it in Windows Settings › Privacy › Microphone.' : `Microphone unavailable: ${(e as Error).message}`)
    }
  }

  if (mode === 'none') return null
  const live = state === 'listening'
  const left = MAX_RECORD_SECONDS - secs
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void press()}
        disabled={disabled || state === 'writing'}
        aria-label={live ? 'Stop recording' : 'Voice typing'}
        className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full border transition-colors duration-200 disabled:opacity-40 ${
          live ? 'border-tide bg-tide/20 text-tide' : 'border-rope-strong/70 bg-deck text-foam hover:border-tide hover:text-tide'
        }`}
      >
        {live && mode === 'record' && (
          <span className="pointer-events-none absolute inset-0 rounded-full border border-tide/60" style={{ transform: `scale(${1 + Math.min(0.45, level * 1.6)})`, transition: 'transform 90ms linear' }} />
        )}
        {live && mode === 'record' ? <StopIcon /> : <MicIcon />}
      </button>
      {state === 'idle' && (
        <div className="flex overflow-hidden rounded-full border border-rope text-[11px]" role="group" aria-label="Voice language">
          {(['bn-BD', 'en-US'] as const).map((l) => (
            <button key={l} type="button" onClick={() => pickLang(l)} className={`px-2.5 py-1 ${lang === l ? 'bg-deck text-foam' : 'text-mist hover:text-foam'}`}>
              {l === 'bn-BD' ? 'বাংলা' : 'EN'}
            </button>
          ))}
        </div>
      )}
      {live && mode === 'record' && (
        <span className="font-mono text-xs text-tide tabular-nums">
          listening {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
          {left <= 20 && <span className="text-mist"> · {left}s left</span>}
        </span>
      )}
      {live && mode === 'android' && <span className="text-xs text-tide">listening…</span>}
      {state === 'writing' && <span className="text-xs text-mist">writing it down…</span>}
    </div>
  )
}

const MicIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
)
const StopIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
)
