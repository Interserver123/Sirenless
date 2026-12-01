import { describe, expect, it } from 'vitest'
import { appendText, encodeWav, toBase64 } from './voice'

describe('encodeWav', () => {
  it('writes a valid 16 kHz mono PCM16 header and clamps samples', () => {
    const w = encodeWav(new Float32Array([0, 1, -1, 2]), 16000)
    const v = new DataView(w.buffer)
    const tag = (o: number) => String.fromCharCode(...w.subarray(o, o + 4))
    expect(tag(0)).toBe('RIFF')
    expect(tag(8)).toBe('WAVE')
    expect(tag(36)).toBe('data')
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint32(40, true)).toBe(8)
    expect(w.length).toBe(52)
    expect([0, 1, 2, 3].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767])
  })
})

describe('toBase64 / appendText', () => {
  it('base64 matches btoa for small input', () => {
    expect(toBase64(new Uint8Array([72, 105]))).toBe('SGk=')
  })
  it('appends with one space, keeps newlines', () => {
    expect(appendText('', 'আমি')).toBe('আমি')
    expect(appendText('ICT 1st year', 'CGPA 3.5')).toBe('ICT 1st year CGPA 3.5')
    expect(appendText('line\n', 'next')).toBe('line\nnext')
    expect(appendText('keep', '')).toBe('keep')
  })
})
