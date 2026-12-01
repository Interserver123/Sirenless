/** DEV ONLY: scene × timer style gallery for visual checks. #/_preview/focus?scene=rain&style=monolith */
import { Scene } from '../components/focus/Scene'
import { TimerFace } from '../components/focus/TimerFace'
import type { SceneId, TimerStyle } from '../lib/focusPrefs'

export function FocusPreview() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  const scene = (q.get('scene') ?? 'sea') as SceneId
  const style = (q.get('style') ?? 'ring') as TimerStyle
  return (
    <section className="fixed inset-0 overflow-hidden bg-ink text-foam">
      <Scene id={scene} image={null} />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-10">
        <div className="text-center">
          <div className="text-[11px] tracking-[0.2em] text-foam/60 uppercase">on watch</div>
          <div className="font-serif text-3xl">Physics ch 4: Newton’s laws</div>
        </div>
        <TimerFace style={style} remaining={31 * 60 + 12} frac={0.38} breath={false} />
      </div>
    </section>
  )
}
