// The message of a protected playback refused on Windows and Linux, with the way to the same page in another browser.

import * as electron from 'electron'
import { t } from '@shared/i18n'
import { componentsOf, protectedPlaybackAlert, widevineMissing } from '../engine/widevine'
import { openInOtherBrowser, type OtherBrowserHost } from './other-browser'
import type { BrowserWindow } from 'electron'
import type { TabItem } from '@shared/model'

/** How long the message stays: it has a button to reach. */
const SHOWN_MS = 12_000

/** The browser that holds the page. */
export type ProtectedPlaybackHost = OtherBrowserHost & {
  isGuest(): boolean
  showToast(message: string, action?: { label: string; run: () => void }, durationMs?: number, more?: { whole?: boolean }): void
}

const alert = protectedPlaybackAlert()

export function tellProtectedPlayback(
  host: ProtectedPlaybackHost,
  win: BrowserWindow,
  tab: () => Pick<TabItem, 'url' | 'private' | 'spaceId'> | undefined,
  missing = widevineMissing(process.platform, componentsOf(electron))
): void {
  alert(missing, (message) => {
    if (win.isDestroyed()) return false
    // A guest window offers no other browser (as its menus).
    const action = host.isGuest()
      ? undefined
      : {
          label: t('menu.ouvrir-dans-un-autre-navigateur'),
          run: () => {
            const shown = tab()
            if (shown) void openInOtherBrowser(host, win, shown).catch((error: unknown) => console.warn('[widevine] the page could not be opened in another browser:', error))
          }
        }
    host.showToast(message, action, SHOWN_MS, { whole: true })
    return true
  })
}
