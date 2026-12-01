import { Capacitor, registerPlugin } from '@capacitor/core'

export const isAndroid = (): boolean => Capacitor.getPlatform() === 'android'

export interface AndroidGuardianStatus {
  configured: boolean
  deviceOwner: boolean
  accessibility: boolean
  listener: boolean
  dnd: boolean
  notifications: boolean
  battery: boolean
  sessionActive: boolean
  blockedCount: number
  ownerCommand: string
}

export type SettingsPage = 'accessibility' | 'dnd' | 'listener' | 'battery' | 'notifications'

interface GuardianPlugin {
  configure(o: { supabaseUrl: string; publishableKey: string; deviceId: string; deviceSecret: string }): Promise<AndroidGuardianStatus>
  start(): Promise<AndroidGuardianStatus>
  status(): Promise<AndroidGuardianStatus>
  openSettings(o: { which: SettingsPage }): Promise<void>
  hardenFully(): Promise<AndroidGuardianStatus>
}

export const AndroidGuardian = registerPlugin<GuardianPlugin>('Guardian')

/** Android packages blocked during focus sessions (browsers too: phones can't filter by site in v1). */
export const ANDROID_RECOMMENDED: string[] = [
  'com.google.android.youtube',
  'com.facebook.katana',
  'com.facebook.lite',
  'com.facebook.orca',
  'com.instagram.android',
  'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill',
  'com.twitter.android',
  'com.reddit.frontpage',
  'com.netflix.mediaclient',
  'com.whatsapp',
  'com.whatsapp.w4b',
  'org.telegram.messenger',
  'com.discord',
  'com.snapchat.android',
  'com.android.chrome',
  'org.mozilla.firefox',
  'com.opera.browser',
  'com.opera.mini.native',
  'com.brave.browser',
  'com.sec.android.app.sbrowser',
  'com.microsoft.emmx',
  'com.UCMobile.intl',
]
