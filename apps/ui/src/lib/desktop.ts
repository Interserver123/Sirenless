/** Bridge to the Tauri desktop shell. In a plain browser (dev), every call reports "unavailable". */
export const isDesktop = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop()) throw new Error('Only available in the Sirenless desktop app.')
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

export type GuardianStatus = 'running' | 'outdated' | 'stopped' | 'starting' | 'not_installed' | 'unknown' | 'unavailable'

export async function guardianStatus(): Promise<GuardianStatus> {
  if (!isDesktop()) return 'unavailable'
  return call<GuardianStatus>('guardian_status')
}

export async function guardianInstall(config: Record<string, string>): Promise<string> {
  return call<string>('guardian_install', { configJson: JSON.stringify(config) })
}
