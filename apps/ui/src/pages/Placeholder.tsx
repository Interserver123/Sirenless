import type { ReactNode } from 'react'

export function Placeholder({ title, phase, children }: { title: string; phase: string; children?: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm text-mute">Arrives in {phase}.</p>
      {children}
    </section>
  )
}
