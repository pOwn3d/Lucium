// The settings that do nothing on a system, so that no screen offers them there (docs/plateformes.md §2.5). One table, read by the Settings window, its
// counts and its guided questions, and by whatever else would offer one of them. A value left in a state file or a restored backup stays as it is.

import type { Settings } from './model'
import { PLATFORM_FACTS, platformOf, type PlatformFacts } from './platform'

type Fact = 'vibrancy' | 'dock' | 'touchId' | 'openWithBundle' | 'systemTranslation'

export const SETTING_NEEDS: Readonly<Partial<Record<keyof Settings, Fact>>> = {
  windowVibrancy: 'vibrancy',
  // The opacity only counts while a material is behind the window (window-look.ts).
  sidebarOpacity: 'vibrancy',
  raiseAllWindows: 'dock',
  appIcon: 'dock',
  dockUnreadBadge: 'dock',
  passwordTouchIdOnFill: 'touchId',
  lockTouchId: 'touchId',
  translateSystemEngine: 'systemTranslation',
  openWithMemory: 'openWithBundle',
  openWithApps: 'openWithBundle'
}

/** Whether this system has what a thing needs. Anything that is not a string (a snapshot with no platform) gets the macOS behaviour, as `updatesByHand`. */
export function systemOffers(fact: keyof PlatformFacts & Fact, platform: unknown): boolean {
  return typeof platform !== 'string' || PLATFORM_FACTS[platformOf(platform)][fact]
}

/** Whether the row of a setting is shown on this system. */
export function settingShown(key: string, platform: unknown): boolean {
  const fact = SETTING_NEEDS[key as keyof Settings]
  return fact === undefined || systemOffers(fact, platform)
}
