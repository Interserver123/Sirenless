/**
 * Procedural ambient sound (Web Audio). Everything is synthesised on the device:
 * no audio files, no licences, works offline, ~0 KB added to the app.
 *
 *   rain   pink noise, band-limited like rain on a window, with gusts
 *   sea    brown noise with slow swells (≈ waves every 10–14 s)
 *   wind   pink noise through a slowly wandering band-pass
 *   fire   low rumble + random crackles
 *   brown  brown noise (deep, steady)
 *   pink   pink noise (balanced, steady)
 *   pads   "night pads": slow, soft major-7th chords + sparse music-box notes (generative, never loops)
 */
export type SoundId = 'rain' | 'sea' | 'wind' | 'fire' | 'brown' | 'pink' | 'pads'

export const SOUNDS: { id: SoundId; label: string; hint: string }[] = [
  { id: 'rain', label: 'Rain', hint: 'on the window' },
  { id: 'sea', label: 'Sea', hint: 'slow swells' },
  { id: 'wind', label: 'Wind', hint: 'open deck' },
  { id: 'fire', label: 'Fire', hint: 'crackling' },
  { id: 'pads', label: 'Night pads', hint: 'soft music' },
  { id: 'brown', label: 'Brown noise', hint: 'deep focus' },
  { id: 'pink', label: 'Pink noise', hint: 'balanced' },
]

type Channel = { gain: GainNode; stop: () => void }

/** Pure helper (tested): the generative chord loop, as MIDI notes. */
export const PAD_PROGRESSION: number[][] = [
  [48, 55, 59, 64], // Cmaj7
  [45, 52, 55, 60], // Am7
  [41, 48, 52, 57], // Fmaj7
  [43, 50, 55, 59], // G6-ish
]
export const PENTATONIC = [72, 74, 76, 79, 81, 84] // C major pentatonic, upper register
export const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12)

export class AmbientEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private channels = new Map<SoundId, Channel>()
  private noise = new Map<'white' | 'pink' | 'brown', AudioBuffer>()

  private ensure(): AudioContext {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.9
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  private buffer(kind: 'white' | 'pink' | 'brown'): AudioBuffer {
    const ctx = this.ensure()
    const cached = this.noise.get(kind)
    if (cached) return cached
    const len = ctx.sampleRate * 6
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1
        if (kind === 'white') d[i] = w * 0.5
        else if (kind === 'pink') {
          // Paul Kellet's refined pink filter
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
          b6 = w * 0.115926
        } else {
          last = (last + 0.02 * w) / 1.02
          d[i] = last * 3.5
        }
      }
    }
    this.noise.set(kind, buf)
    return buf
  }

  private loop(kind: 'white' | 'pink' | 'brown'): AudioBufferSourceNode {
    const src = this.ensure().createBufferSource()
    src.buffer = this.buffer(kind)
    src.loop = true
    src.loopStart = Math.random() * 2 // decorrelate channels that share a buffer
    src.start(0, src.loopStart)
    return src
  }

  private lfo(freq: number, depth: number, target: AudioParam): OscillatorNode {
    const ctx = this.ensure()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = freq
    g.gain.value = depth
    o.connect(g).connect(target)
    o.start()
    return o
  }

  private build(id: SoundId, out: GainNode): () => void {
    const ctx = this.ensure()
    const nodes: AudioScheduledSourceNode[] = []
    const timers: ReturnType<typeof setInterval>[] = []
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
      const b = ctx.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      return b
    }

    if (id === 'brown' || id === 'pink') {
      const src = this.loop(id)
      src.connect(out)
      nodes.push(src)
    } else if (id === 'rain') {
      const src = this.loop('pink')
      const hp = filter('highpass', 450)
      const lp = filter('lowpass', 7000)
      const swell = ctx.createGain()
      swell.gain.value = 0.85
      src.connect(hp).connect(lp).connect(swell).connect(out)
      nodes.push(src, this.lfo(0.07, 0.15, swell.gain)) // gusts
    } else if (id === 'sea') {
      const src = this.loop('brown')
      const lp = filter('lowpass', 750)
      const swell = ctx.createGain()
      swell.gain.value = 0.55
      src.connect(lp).connect(swell).connect(out)
      nodes.push(src, this.lfo(0.085, 0.45, swell.gain), this.lfo(0.043, 0.18, swell.gain), this.lfo(0.085, 380, lp.frequency))
    } else if (id === 'wind') {
      const src = this.loop('pink')
      const bp = filter('bandpass', 550, 1.4)
      const g = ctx.createGain()
      g.gain.value = 0.9
      src.connect(bp).connect(g).connect(out)
      nodes.push(src, this.lfo(0.06, 280, bp.frequency), this.lfo(0.11, 0.3, g.gain))
    } else if (id === 'fire') {
      const src = this.loop('brown')
      const lp = filter('lowpass', 380)
      src.connect(lp).connect(out)
      nodes.push(src)
      const crackle = () => {
        const n = 1 + Math.floor(Math.random() * 3)
        for (let i = 0; i < n; i++) {
          const t = ctx.currentTime + Math.random() * 0.4
          const b = ctx.createBufferSource()
          b.buffer = this.buffer('white')
          const hp = filter('highpass', 1800 + Math.random() * 2500)
          const env = ctx.createGain()
          env.gain.setValueAtTime(0, t)
          env.gain.linearRampToValueAtTime(0.25 + Math.random() * 0.45, t + 0.002)
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + Math.random() * 0.05)
          b.connect(hp).connect(env).connect(out)
          b.start(t, Math.random() * 4, 0.12)
        }
      }
      timers.push(setInterval(crackle, 380))
    } else if (id === 'pads') {
      // soft lowpassed chords through a gentle feedback echo
      const lp = filter('lowpass', 1500)
      const delay = ctx.createDelay(1)
      delay.delayTime.value = 0.42
      const fb = ctx.createGain()
      fb.gain.value = 0.32
      lp.connect(out)
      lp.connect(delay)
      delay.connect(fb).connect(delay)
      delay.connect(out)
      let step = 0
      const chord = () => {
        const notes = PAD_PROGRESSION[step++ % PAD_PROGRESSION.length]!
        const t = ctx.currentTime + 0.05
        for (const m of notes) {
          for (const [type, detune, vol] of [['sine', 0, 0.06], ['triangle', 6, 0.025]] as const) {
            const o = ctx.createOscillator()
            o.type = type
            o.frequency.value = midiToHz(m)
            o.detune.value = detune
            const env = ctx.createGain()
            env.gain.setValueAtTime(0, t)
            env.gain.linearRampToValueAtTime(vol, t + 2.6)
            env.gain.setValueAtTime(vol, t + 6)
            env.gain.linearRampToValueAtTime(0, t + 9.5)
            o.connect(env).connect(lp)
            o.start(t)
            o.stop(t + 10)
          }
        }
      }
      const pluck = () => {
        if (Math.random() < 0.45) return
        const t = ctx.currentTime + Math.random() * 0.8
        const o = ctx.createOscillator()
        o.type = 'sine'
        o.frequency.value = midiToHz(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)]!)
        const env = ctx.createGain()
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(0.05, t + 0.01)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 2.4)
        o.connect(env).connect(lp)
        o.start(t)
        o.stop(t + 2.5)
      }
      chord()
      timers.push(setInterval(chord, 8000), setInterval(pluck, 1700))
    }

    return () => {
      timers.forEach(clearInterval)
      nodes.forEach((n) => {
        try {
          n.stop()
        } catch {
          /* already stopped */
        }
      })
    }
  }

  /** 0 = off. Fades in/out over ~1.2 s so nothing ever clicks or startles. */
  setVolume(id: SoundId, v: number): void {
    const vol = Math.max(0, Math.min(1, v))
    const ctx = this.ensure()
    let ch = this.channels.get(id)
    if (vol > 0 && !ch) {
      const gain = ctx.createGain()
      gain.gain.value = 0
      gain.connect(this.master!)
      ch = { gain, stop: this.build(id, gain) }
      this.channels.set(id, ch)
    }
    if (!ch) return
    const now = ctx.currentTime
    ch.gain.gain.cancelScheduledValues(now)
    ch.gain.gain.setValueAtTime(ch.gain.gain.value, now)
    ch.gain.gain.linearRampToValueAtTime(vol * vol, now + 1.2) // perceptual (squared) curve
    if (vol === 0) {
      const c = ch
      this.channels.delete(id)
      setTimeout(() => {
        c.stop()
        c.gain.disconnect()
      }, 1400)
    }
  }

  stopAll(): void {
    for (const id of [...this.channels.keys()]) this.setVolume(id, 0)
  }
}

/** One engine per app so sound continues smoothly between the start screen and the session. */
let shared: AmbientEngine | null = null
export const ambient = (): AmbientEngine => (shared ??= new AmbientEngine())
