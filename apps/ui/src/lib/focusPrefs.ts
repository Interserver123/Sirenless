/** Per-device focus-room preferences (localStorage; the app works fine if storage is unavailable). */
import type { SoundId } from './ambient'

export type TimerStyle = 'ring' | 'monolith' | 'horizon'
export type SceneId = 'abyss' | 'sea' | 'rain' | 'aurora' | 'dusk' | 'custom'

export interface FocusPrefs {
  style: TimerStyle
  scene: SceneId
  volumes: Partial<Record<SoundId, number>>
}

const KEY = 'sirenless.focus.prefs'
const IMG = 'sirenless.focus.image'
export const DEFAULT_PREFS: FocusPrefs = { style: 'ring', scene: 'sea', volumes: {} }

export function loadPrefs(): FocusPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FocusPrefs>
    return { ...DEFAULT_PREFS, ...p, volumes: { ...(p.volumes ?? {}) } }
  } catch {
    return DEFAULT_PREFS
  }
}

export function savePrefs(p: FocusPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* ignore */
  }
}

export function loadImage(): string | null {
  try {
    return localStorage.getItem(IMG)
  } catch {
    return null
  }
}

/** Downscale to ≤1920 px JPEG (~300 KB) so it fits in local storage and stays crisp. */
export async function saveImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('Could not read that image'))
      i.src = url
    })
    const scale = Math.min(1, 1920 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * scale)
    c.height = Math.round(img.height * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const data = c.toDataURL('image/jpeg', 0.82)
    try {
      localStorage.setItem(IMG, data)
    } catch {
      throw new Error('Image too large to keep on this device. Try a smaller one.')
    }
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}
