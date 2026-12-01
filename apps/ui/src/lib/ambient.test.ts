import { describe, expect, it } from 'vitest'
import { midiToHz, PAD_PROGRESSION, PENTATONIC, SOUNDS } from './ambient'

describe('ambient music theory', () => {
  it('A4 = 440 Hz, C4 ≈ 261.6 Hz', () => {
    expect(midiToHz(69)).toBe(440)
    expect(midiToHz(60)).toBeCloseTo(261.63, 1)
  })
  it('pads are 4-voice chords in a calm register', () => {
    for (const c of PAD_PROGRESSION) {
      expect(c).toHaveLength(4)
      for (const n of c) expect(n).toBeGreaterThanOrEqual(40)
      for (const n of c) expect(n).toBeLessThanOrEqual(67)
    }
  })
  it('music-box notes stay in C major pentatonic (no dissonant semitones)', () => {
    const pcs = new Set(PENTATONIC.map((n) => n % 12))
    for (const pc of pcs) expect([0, 2, 4, 7, 9]).toContain(pc)
  })
  it('every sound has a label', () => {
    expect(SOUNDS.map((s) => s.id)).toEqual(['rain', 'sea', 'wind', 'fire', 'pads', 'brown', 'pink'])
  })
})
