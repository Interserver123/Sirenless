/**
 * Voice typing (Bangla + English).
 * - Android: the phone's own speech recognizer via the native Voice plugin. Free, no AI call.
 * - Desktop (WebView2 has no working Web Speech API): record the mic, convert to 16 kHz mono WAV,
 *   transcribe through ai-gateway ('transcribe' route, budgeted and logged like every AI call).
 */
import { registerPlugin } from '@capacitor/core'
import { ai } from './ai'
import { isAndroid } from './android'

export const MAX_RECORD_SECONDS = 180
const RATE = 16000

interface VoiceNative {
  listen(o: { lang: string; prompt?: string }): Promise<{ text: string }>
}
const VoiceAndroid = registerPlugin<VoiceNative>('Voice')

/** PCM float samples (-1..1, mono) → 16-bit WAV bytes. Pure; tested. */
export function encodeWav(samples: Float32Array, rate = RATE): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true) // PCM chunk size
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true) // byte rate
  v.setUint16(32, 2, true) // block align
  v.setUint16(34, 16, true) // bits
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Uint8Array(buf)
}

export function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** Any recorded blob (webm/opus etc.) → 16 kHz mono WAV. */
async function blobToWav(blob: Blob): Promise<Uint8Array> {
  const ctx = new AudioContext()
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE)
    const src = off.createBufferSource()
    src.buffer = decoded
    src.connect(off.destination)
    src.start()
    const out = await off.startRendering()
    return encodeWav(out.getChannelData(0))
  } finally {
    void ctx.close()
  }
}

export interface Recording {
  stop(): Promise<string> // resolves to the transcript
  cancel(): void
  level(): number // 0..1 mic level for the meter
}

/** Desktop: start recording; stop() transcribes. Auto-stops at MAX_RECORD_SECONDS. */
export async function startRecording(onAutoStop: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
  const rec = new MediaRecorder(stream)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const meterCtx = new AudioContext()
  const analyser = meterCtx.createAnalyser()
  analyser.fftSize = 512
  meterCtx.createMediaStreamSource(stream).connect(analyser)
  const data = new Uint8Array(analyser.fftSize)
  const timer = setTimeout(onAutoStop, MAX_RECORD_SECONDS * 1000)
  const release = () => {
    clearTimeout(timer)
    stream.getTracks().forEach((t) => t.stop())
    void meterCtx.close()
  }
  rec.start()
  return {
    level() {
      analyser.getByteTimeDomainData(data)
      let peak = 0
      for (const x of data) peak = Math.max(peak, Math.abs(x - 128) / 128)
      return peak
    },
    cancel() {
      rec.onstop = null
      if (rec.state !== 'inactive') rec.stop()
      release()
    },
    stop: () =>
      new Promise<string>((resolve, reject) => {
        rec.onstop = async () => {
          release()
          try {
            const wav = await blobToWav(new Blob(chunks, { type: rec.mimeType }))
            if (wav.length < 44 + RATE) return resolve('') // under half a second: nothing said
            const r = await ai<{ text: string }>('transcribe', { audio: toBase64(wav) })
            resolve(r.text.trim())
          } catch (e) {
            reject(e)
          }
        }
        rec.stop()
      }),
  }
}

/** Android: one-shot native recognition (the system shows its own listening sheet). */
export async function listenAndroid(lang: string): Promise<string> {
  const r = await VoiceAndroid.listen({ lang, prompt: lang.startsWith('bn') ? 'বলুন…' : 'Speak…' })
  return (r.text ?? '').trim()
}

export const voiceMode = (): 'android' | 'record' | 'none' =>
  isAndroid() ? 'android' : typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined' ? 'record' : 'none'

/** Append dictated text to an existing draft with sensible spacing. */
export const appendText = (prev: string, add: string): string => {
  if (!add) return prev
  if (!prev.trim()) return add
  return /[\s\n]$/.test(prev) ? prev + add : `${prev} ${add}`
}
