import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`surface rounded-[var(--radius-card)] p-4 ${className}`}>{children}</div>
}

/** Serif heading used for page titles and the numbers that matter. */
export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <h2 className="font-serif text-4xl leading-none tracking-tight">{children}</h2>
      {sub && <p className="mt-2 text-sm text-mist">{sub}</p>}
    </div>
  )
}

/**
 * lantern = the ONE primary action on a screen (warm, lit).
 * tide = normal confirm. ghost = secondary. danger = destructive. siren = breaks focus.
 */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'lantern' | 'primary' | 'ghost' | 'danger' | 'siren' }
export function Button({ variant = 'primary', className = '', ...p }: BtnProps) {
  const v = {
    lantern: 'bg-lantern text-ink lantern-glow hover:brightness-105',
    primary: 'bg-tide/15 text-tide border border-tide/40 hover:bg-tide/25',
    ghost: 'border border-rope text-foam hover:bg-deck',
    danger: 'border border-coral/60 text-coral hover:bg-coral/10',
    siren: 'border border-siren/60 text-siren hover:bg-siren/10',
  }[variant]
  return (
    <button
      {...p}
      className={`rounded-[var(--radius-control)] px-3.5 py-1.5 text-sm font-medium transition-[background,filter] duration-200 ease-[var(--ease-calm)] disabled:opacity-40 ${v} ${className}`}
    />
  )
}

const field =
  'w-full rounded-[var(--radius-control)] border border-rope-strong/60 bg-deck px-3 py-1.5 text-sm text-foam placeholder:text-mist/70 outline-none focus:border-tide'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${field} ${p.className ?? ''}`} />
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${field} ${p.className ?? ''}`} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-mist">{label}</span>
      {children}
    </label>
  )
}

export function ErrorText({ msg }: { msg: string | null | undefined }) {
  return msg ? <p className="rounded-lg border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral">{msg}</p> : null
}

/** Pace badge: ≥1 on track, 0.7–1 behind, <0.7 at risk, null = too early to judge. */
export function PaceBadge({ pace }: { pace: number | null | undefined }) {
  if (pace == null) return <span className="rounded-full bg-deck px-2 py-0.5 text-xs text-mist">too early</span>
  const [cls, txt] =
    pace >= 1 ? ['text-kelp', 'on track'] : pace >= 0.7 ? ['text-lantern', 'behind'] : ['text-coral', 'at risk']
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {txt} <span className="font-mono text-mist">{pace.toFixed(2)}</span>
    </span>
  )
}

/**
 * Progress against the Horizon: the fill is where you are, the hairline is where you should be today.
 * Behind the horizon → the gap is shaded so the shortfall is visible, not just implied.
 */
export function ProgressBar({ value, expected }: { value: number; expected?: number | null }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  const exp = expected == null ? null : Math.round(Math.min(1, Math.max(0, expected)) * 100)
  const gap = exp != null && exp > pct
  return (
    <div className="relative h-1.5 w-full rounded-full bg-deck">
      {gap && <div className="absolute h-1.5 rounded-full bg-coral/25" style={{ left: `${pct}%`, width: `${exp! - pct}%` }} />}
      <div className="relative h-1.5 rounded-full bg-tide transition-[width] duration-500 ease-[var(--ease-calm)]" style={{ width: `${pct}%` }} />
      {exp != null && (
        <div className="absolute -top-1.5 h-[18px] w-px bg-foam/80" style={{ left: `${exp}%` }} title={`horizon: ${exp}% expected by today`} />
      )}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-mist">{children}</p>
}
