// The buttons of the strip of a local site, at the door of the main process (channel `localSiteAction`). The interface says which tab the
// strip is under and which button was pressed; neither is trusted. An action runs only for the tab on screen, and only while that tab
// has a strip, so that it reaches that tab's own page and its own cookies (the private context or the container of the tab included).

import { activeTab } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { isLocalSiteAction, localStripShown } from '@shared/local-site'
import type { SidebarState, TabItem } from '@shared/model'
import type { DevToolsRequest } from '@shared/devtools-request'
import type { CopyUrlFormat } from '@shared/copy-url'

/** What the strip needs of the browser. */
export interface LocalSiteHost {
  snapshot(): { state: SidebarState }
  isTabLocked(tab: Pick<TabItem, 'spaceId'>): boolean
  devTools(request: DevToolsRequest): void
  hardReload(): void
  clearSiteData(): Promise<void>
  copyUrl(format: CopyUrlFormat): Promise<void>
  showToast(message: string): void
}

export function runLocalSiteAction(browser: LocalSiteHost, tabId: unknown, action: unknown): void {
  if (!isLocalSiteAction(action)) return
  const { state } = browser.snapshot()
  const tab = activeTab(state)
  if (!tab || tab.id !== tabId || browser.isTabLocked(tab)) return
  const { localSiteStrip: enabled, developerHosts } = state.settings
  if (!localStripShown({ enabled, url: tab.url, developerHosts })) return
  if (action === 'dev-tools') browser.devTools('tools')
  else if (action === 'reload') browser.hardReload()
  else if (action === 'clear-data')
    void browser.clearSiteData().catch((error: unknown) => {
      console.error('[local-site] cannot clear site data:', error)
      browser.showToast(t('local-site.donnees-non-effacees'))
    })
  else void browser.copyUrl('plain').catch((error: unknown) => console.error('[local-site] cannot copy the address:', error))
}
