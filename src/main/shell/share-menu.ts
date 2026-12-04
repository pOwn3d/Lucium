// The share menu of the system. `ShareMenu` exists on macOS alone: every opening goes through here, so that no other system builds one.

import { ShareMenu, type BrowserWindow, type SharingItem } from 'electron'
import { t } from '@shared/i18n'
import { currentPlatform } from '../platform'

/** Whether this system has a share menu: what offers "Share" asks it. */
export const hasShareMenu = (): boolean => currentPlatform().facts.shareSheet

/** Opens the share menu on `item`. Where there is none it throws, with a text a caller can show: the entries are not offered there. */
export function popupShareMenu(item: SharingItem, at: { window: BrowserWindow; x?: number; y?: number }): void {
  if (!hasShareMenu()) throw new Error(t('platform.pas-de-menu-de-partage'))
  new ShareMenu(item).popup(at)
}
