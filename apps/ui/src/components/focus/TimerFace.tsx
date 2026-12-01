import { mmss } from '../../lib/dates'
import type { TimerStyle } from '../../lib/focusPrefs'

export const STYLES: { id: TimerStyle; label: string }[] = [
  { id: 'ring', label: 'Ring' },
  { id: 'monolith', label: 'Monolith' },
  { id: 'horizon', label: 'Horizon' },
]

/** remaining in seconds (negative = overtime), frac 0..1 of planned time elapsed. */
export function TimerFace({ style, remaining, frac, breath }: { style: TimerStyle; remaining: number; frac: number; breath: boolean }) {
  const over = remaining < 0
  const digits = over ? `+${mmss(-remaining)}` : mmss(remaining)
  const color = over ? 'text-kelp' : 'text-foam'

  if (style === 'monolith') {
    return (
      <div className="flex w-full flex-col items-center gap-6">
        <div className={`font-mono leading-none font-light tabular-nums ${color}`} style={{ fontSize: 'clamp(5rem, 19vw, 17rem)', letterSpacing: '-0.04em', textShadow: '0 2px 40px rgba(5,7,13,0.6)' }}>
          {digits}
        </div>
        <div className="h-[3px] w-[min(70vw,720px)] overflow-hidden rounded-full bg-foam/10">
          <div className={`h-full rounded-full ${over ? 'bg-kelp' : 'bg-tide'}`} style={{ width: `${frac * 100}%`, transition: 'width 1s linear' }} />
        </div>
      </div>
    )
  }

  if (style === 'horizon') {
    return (
      <div className="flex w-full flex-col items-center gap-10">
        <div className={`font-serif leading-none tabular-nums ${color}`} style={{ fontSize: 'clamp(4.5rem, 12vw, 10rem)', textShadow: '0 2px 40px rgba(5,7,13,0.6)' }}>
          {digits}
        </div>
        {/* the boat crosses the horizon as time passes */}
        <div className="relative w-[min(86vw,1000px)]">
          <div className="h-px w-full bg-foam/25" />
          <div className={`absolute top-0 left-0 h-px ${over ? 'bg-kelp' : 'bg-tide'}`} style={{ width: `${frac * 100}%`, transition: 'width 1s linear' }} />
          <div className="absolute -top-[7px] h-[15px] w-[15px] -translate-x-1/2 rounded-full bg-foam" style={{ left: `${frac * 100}%`, transition: 'left 1s linear', boxShadow: '0 0 18px 4px rgba(237,230,218,0.25)' }} />
        </div>
      </div>
    )
  }

  // ring
  const R = 150
  const C = 2 * Math.PI * R
  return (
    <div className="relative grid place-items-center">
      {breath && <div className="breath absolute h-[min(78vmin,420px)] w-[min(78vmin,420px)] rounded-full border border-tide/40" />}
      <svg viewBox="0 0 340 340" className="h-[min(70vmin,380px)] w-[min(70vmin,380px)] -rotate-90">
        <circle cx="170" cy="170" r={R} fill="rgba(10,13,18,0.35)" stroke="rgba(237,230,218,0.10)" strokeWidth="5" />
        <circle
          cx="170" cy="170" r={R} fill="none" stroke={over ? 'var(--color-kelp)' : 'var(--color-tide)'} strokeWidth="5"
          strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, frac))} style={{ transition: 'stroke-dashoffset 1s linear' }}
        />
      </svg>
      <div className={`absolute font-mono tabular-nums ${color}`} style={{ fontSize: 'clamp(3rem, 10vmin, 5rem)' }}>{digits}</div>
    </div>
  )
}
