// The system's own light or dark, whatever Lucium is forced to: `nativeTheme.shouldUseDarkColors` follows `themeSource`, which « Apparence de Lucium »
// sets, so it cannot say what « Automatique » will give. Used when an appearance file asks for « Automatique » (shared/appearance.ts, `importPlan`).

import type { Scheme } from '@shared/design-tokens'

export interface SchemeSources {
  platform: NodeJS.Platform
  theme: { themeSource: string; shouldUseDarkColors: boolean; shouldUseDarkColorsForSystemIntegratedUI?: boolean }
  /** macOS only (`systemPreferences.getUserDefault`). */
  userDefault(key: string): string
}

export function systemScheme({ platform, theme, userDefault }: SchemeSources): Scheme {
  const dark = (value: boolean): Scheme => (value ? 'dark' : 'light')
  if (theme.themeSource === 'system') return dark(theme.shouldUseDarkColors)
  if (platform === 'darwin') return dark(userDefault('AppleInterfaceStyle') === 'Dark')
  // Windows says it of its own surfaces. Linux says nothing once forced: the forced scheme is all there is.
  if (platform === 'win32') return dark(theme.shouldUseDarkColorsForSystemIntegratedUI === true)
  return dark(theme.shouldUseDarkColors)
}
