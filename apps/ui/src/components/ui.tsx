import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-navy p-4 ${className}`}>{children}</div>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }
export function Button({ variant = 'primary', className = '', ...p }: BtnProps) {
  const v =
    variant === 'primary'
      ? 'bg-accent text-white'
      : variant === 'danger'
        ? 'border border-risk/60 text-risk'
        : 'border border-line text-ink hover:bg-navy-2'
  return <button {...p} className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-40 ${v} ${className}`} />
}

const field = 'w-full rounded-lg border border-line bg-navy-2 px-3 py-1.5 text-sm outline-none focus:border-accent'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${field} ${p.className ?? ''}`} />
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${field} ${p.className ?? ''}`} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-mute">{label}</span>
      {children}
    </label>
  )
}

export function ErrorText({ msg }: { msg: string | null | undefined }) {
  return msg ? <p className="rounded-lg border border-risk/40 bg-risk/10 px-3 py-2 text-sm text-risk">{msg}</p> : null
}

/** Pace badge: ≥1 on track, 0.7–1 behind, <0.7 at risk, null = too early to judge. */
export function PaceBadge({ pace }: { pace: number | null | undefined }) {
  if (pace == null) return <span className="rounded-full bg-navy-2 px-2 py-0.5 text-xs text-mute">too early</span>
  const [cls, txt] =
    pace >= 1 ? ['bg-ok/15 text-ok', 'on track'] : pace >= 0.7 ? ['bg-warn/15 text-warn', 'behind'] : ['bg-risk/15 text-risk', 'at risk']
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{txt} · {pace.toFixed(2)}</span>
}

/** Progress bar with an "expected by now" marker. */
export function ProgressBar({ value, expected }: { value: number; expected?: number | null }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  const exp = expected == null ? null : Math.round(Math.min(1, Math.max(0, expected)) * 100)
  return (
    <div className="relative h-2 w-full rounded-full bg-navy-2">
      <div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} />
      {exp != null && <div className="absolute -top-1 h-4 w-0.5 bg-ink/70" style={{ left: `${exp}%` }} title={`expected ${exp}%`} />}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-mute">{children}</p>
}
