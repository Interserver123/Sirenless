import { useMemo } from 'react'
import type { SceneId } from '../../lib/focusPrefs'

export const SCENES: { id: SceneId; label: string }[] = [
  { id: 'sea', label: 'Night sea' },
  { id: 'rain', label: 'Rain glass' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'abyss', label: 'Abyss' },
  { id: 'custom', label: 'Your image' },
]

/** Deterministic pseudo-random so stars/raindrops don't jump between renders. */
function seeded(n: number, seed: number) {
  let s = seed
  return Array.from({ length: n }, () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  })
}

/** Full-bleed, slow, low-contrast backdrops drawn in code (no image files). Motion stops with prefers-reduced-motion. */
export function Scene({ id, image }: { id: SceneId; image: string | null }) {
  const stars = useMemo(() => {
    const r = seeded(240, 7)
    return Array.from({ length: 80 }, (_, i) => ({ x: r[i * 3]! * 100, y: r[i * 3 + 1]! * 55, s: 0.4 + r[i * 3 + 2]! * 1.2 }))
  }, [])
  const drops = useMemo(() => {
    const r = seeded(300, 13)
    return Array.from({ length: 90 }, (_, i) => ({ x: r[i * 3]! * 100, d: 0.6 + r[i * 3 + 1]! * 0.9, delay: -r[i * 3 + 2]! * 2, h: 40 + r[i * 3 + 1]! * 70 }))
  }, [])

  // moonlight on water: many thin, irregular glints, denser and wider toward the viewer
  const glints = useMemo(() => {
    const r = seeded(200, 21)
    return Array.from({ length: 34 }, (_, i) => {
      const t = i / 33 // 0 at the horizon → 1 near the viewer
      const w = 6 + t * 34 + r[i * 5]! * 18
      return {
        w, h: 0.5 + r[i * 5 + 1]! * 0.9 + t * 0.6,
        x: 50 - w / 2 + (r[i * 5 + 2]! - 0.5) * (10 + t * 26),
        y: Math.pow(t, 1.35) * 96 + r[i * 5 + 3]! * 2,
        o: 0.08 + (1 - t) * 0.32 + r[i * 5 + 4]! * 0.12,
        delay: r[i * 5 + 3]! * 4, dur: 2.5 + r[i * 5 + 4]! * 3,
      }
    })
  }, [])

  const Stars = ({ opacity = 1 }: { opacity?: number }) => (
    <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden style={{ opacity }}>
      {stars.map((s, i) => (
        <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.s} fill="var(--color-foam)" className="scene-twinkle" style={{ animationDelay: `${(i % 9) * 0.7}s`, opacity: 0.25 + (i % 4) * 0.12 }} />
      ))}
    </svg>
  )

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {id === 'abyss' && (
        <div className="absolute inset-0 bg-ink">
          <Stars opacity={0.6} />
        </div>
      )}

      {id === 'sea' && (
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #05070d 0%, #0b1424 55%, #0c1a2a 62%, #07101b 100%)' }}>
          <Stars />
          {/* moon + its path on the water */}
          <div className="absolute top-[14%] right-[16%] h-20 w-20 rounded-full sm:h-28 sm:w-28" style={{ background: '#ede6da', boxShadow: '0 0 60px 18px rgba(237,230,218,0.10)' }} />
          {/* moonlight path: glints that thin out toward the viewer, gently shimmering */}
          <svg className="absolute top-[61%] right-[16%] h-[36%] w-36 translate-x-[14%] sm:w-44" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><filter id="glint-blur"><feGaussianBlur stdDeviation="0.35" /></filter></defs>
            <g filter="url(#glint-blur)">
              {glints.map((g, i) => (
                <rect key={i} x={g.x} y={g.y} width={g.w} height={g.h} rx={g.h / 2} fill="#ede6da"
                  className="scene-twinkle" style={{ opacity: g.o, animationDelay: `${g.delay}s`, animationDuration: `${g.dur}s` }} />
              ))}
            </g>
          </svg>
          {[0, 1, 2].map((l) => (
            <svg key={l} className="scene-wave absolute left-0 h-[30%] w-[200%]" style={{ bottom: `${-4 + l * 6}%`, animationDuration: `${38 + l * 14}s`, opacity: 0.75 - l * 0.15 }} viewBox="0 0 1600 200" preserveAspectRatio="none">
              <path d="M0 60 Q 100 30 200 60 T 400 60 T 600 60 T 800 60 T 1000 60 T 1200 60 T 1400 60 T 1600 60 V200 H0 Z" fill={['#0f2638', '#0b1d2c', '#08141f'][l]} />
              <path d="M0 60 Q 100 30 200 60 T 400 60 T 600 60 T 800 60 T 1000 60 T 1200 60 T 1400 60 T 1600 60" fill="none" stroke="#ede6da" strokeOpacity={0.07 - l * 0.015} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>
          ))}
        </div>
      )}

      {id === 'rain' && (
        <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 70% 10%, #1a2a3c 0%, #0d1522 45%, #070b12 100%)' }}>
          {/* blurred city lights behind the glass */}
          {[[18, 70, '#f0a93b'], [34, 78, '#3bb8a9'], [62, 74, '#f0a93b'], [80, 82, '#9a8cf2'], [48, 86, '#ede6da']].map(([x, y, c], i) => (
            <div key={i} className="absolute h-24 w-24 rounded-full opacity-25 blur-2xl" style={{ left: `${x}%`, top: `${y}%`, background: c as string }} />
          ))}
          {drops.map((d, i) => (
            <span key={i} className="scene-rain absolute top-[-15%] w-px" style={{ left: `${d.x}%`, height: `${d.h}px`, animationDuration: `${d.d}s`, animationDelay: `${d.delay}s`, background: 'linear-gradient(180deg, transparent, rgba(237,230,218,0.35))' }} />
          ))}
        </div>
      )}

      {id === 'aurora' && (
        <div className="absolute inset-0 bg-ink">
          <Stars opacity={0.5} />
          <div className="scene-aurora absolute -top-1/4 left-[-10%] h-[70%] w-[70%] rounded-full opacity-25 blur-3xl" style={{ background: 'var(--color-tide)' }} />
          <div className="scene-aurora absolute top-[5%] right-[-15%] h-[60%] w-[60%] rounded-full opacity-20 blur-3xl" style={{ background: 'var(--color-iris)', animationDelay: '-12s' }} />
          <div className="scene-aurora absolute top-[25%] left-[25%] h-[45%] w-[45%] rounded-full opacity-15 blur-3xl" style={{ background: 'var(--color-kelp)', animationDelay: '-24s' }} />
          <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: 'linear-gradient(0deg, #05070d, transparent)' }} />
        </div>
      )}

      {id === 'dusk' && (
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #0b0f1c 0%, #1b1730 38%, #3a2440 62%, #6b3a3a 74%, #2a1a22 75%, #0a0d12 100%)' }}>
          <Stars opacity={0.45} />
          <div className="absolute top-[62%] left-1/2 h-40 w-40 -translate-x-1/2 rounded-full opacity-60 blur-xl" style={{ background: '#f0a93b' }} />
          <svg className="absolute bottom-0 h-[30%] w-full" viewBox="0 0 1200 300" preserveAspectRatio="none">
            <path d="M0 120 L120 80 L260 130 L380 60 L520 120 L660 70 L820 140 L960 90 L1100 130 L1200 100 V300 H0 Z" fill="#120f18" />
            <path d="M0 200 L180 150 L340 210 L520 160 L700 220 L880 170 L1040 210 L1200 180 V300 H0 Z" fill="#0a0d12" />
          </svg>
        </div>
      )}

      {id === 'custom' && (
        <div className="absolute inset-0 bg-ink">
          {image ? (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${image})` }} />
          ) : (
            <Stars opacity={0.5} />
          )}
          {/* keep the timer legible on any photo */}
          <div className="absolute inset-0" style={{ background: 'radial-gradient(70% 60% at 50% 45%, rgba(10,13,18,0.45), rgba(10,13,18,0.78))' }} />
        </div>
      )}
    </div>
  )
}
