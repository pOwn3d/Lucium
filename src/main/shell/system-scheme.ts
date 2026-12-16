// The system's own light or dark, whatever Lucium is forced to: `nativeTheme.shouldUseDarkColors` follows `themeSource`, which « Apparence de Lucium »
// sets, so it cannot say what « Automatique » will give. Used when an appearance file asks for « Automatique » (shared/appearance.ts, `importPlan`).

import type { Scheme } from '@shared/design-tokens'

export interface SchemeSources {
  platform: NodeJS.Platform
  theme: { themeSource: string; shouldUseDarkColors: boolean }
  /** macOS only (`systemPreferences.getUserDefault`). */
  userDefault(key: string): string
  /** Windows only (shell/default-browser.ts, `registryReader`): what reg.exe printed for one value, null when it is not there. */
  queryRegistry(key: string, value: string): Promise<string | null>
}

// Where Windows keeps the theme of the APPLICATIONS, the one « Automatique » follows. Electron only gives the theme of the system (taskbar) once forced
// (`shouldUseDarkColorsForSystemIntegratedUI`), and « Custom » in Windows Settings sets the two apart.
const PERSONALIZE = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'
const APPS_THEME = 'AppsUseLightTheme'

export async function systemScheme({ platform, theme, userDefault, queryRegistry }: SchemeSources): Promise<Scheme> {
  const dark = (value: boolean): Scheme => (value ? 'dark' : 'light')
  if (theme.themeSource === 'system') return dark(theme.shouldUseDarkColors)
  if (platform === 'darwin') return dark(userDefault('AppleInterfaceStyle') === 'Dark')
  if (platform === 'win32') {
    try {
      const light = new RegExp(`${APPS_THEME}\\s+REG_DWORD\\s+0x([0-9a-f]+)`, 'i').exec((await queryRegistry(PERSONALIZE, APPS_THEME)) ?? '')?.[1]
      if (light !== undefined) return dark(Number.parseInt(light, 16) === 0)
    } catch (error) {
      console.warn('[appearance] cannot read the theme of the applications:', error instanceof Error ? error.message : String(error))
    }
  }
  // Linux says nothing once forced, and Windows may not say: the scheme on screen is all there is.
  return dark(theme.shouldUseDarkColors)
}
