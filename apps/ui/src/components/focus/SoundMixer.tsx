import { ambient, SOUNDS, type SoundId } from '../../lib/ambient'

/** Mix any number of ambient layers; each starts on first touch (browsers block audio before a user gesture). */
export function SoundMixer({ volumes, onChange }: { volumes: Partial<Record<SoundId, number>>; onChange: (v: Partial<Record<SoundId, number>>) => void }) {
  const set = (id: SoundId, v: number) => {
    ambient().setVolume(id, v)
    onChange({ ...volumes, [id]: v })
  }
  const anyOn = Object.values(volumes).some((v) => (v ?? 0) > 0)
  return (
    <div className="space-y-3">
      {SOUNDS.map((s) => {
        const v = volumes[s.id] ?? 0
        return (
          <div key={s.id} className="flex items-center gap-3">
            <button
              onClick={() => set(s.id, v > 0 ? 0 : 0.5)}
              className={`w-32 shrink-0 rounded-[10px] px-3 py-1.5 text-left text-sm transition-colors ${v > 0 ? 'bg-tide/15 text-tide' : 'text-mist hover:text-foam'}`}
            >
              {s.label}
              <span className="block text-[10px] text-mist">{s.hint}</span>
            </button>
            <input
              type="range" min="0" max="100" value={Math.round(v * 100)} aria-label={`${s.label} volume`}
              onChange={(e) => set(s.id, Number(e.target.value) / 100)}
              className="w-full accent-[var(--color-tide)]"
            />
          </div>
        )
      })}
      {anyOn && (
        <button className="text-xs text-mist hover:text-foam" onClick={() => { ambient().stopAll(); onChange({}) }}>Silence all</button>
      )}
    </div>
  )
}
