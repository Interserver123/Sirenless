import type { ReactNode } from 'react'

export function Placeholder({ title, phase, children }: { title: string; phase: string; children?: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-4xl leading-none tracking-tight">{title}</h2>
      <p className="text-sm text-mist">Arrives in {phase}.</p>
      {children}
    </section>
  )
}
