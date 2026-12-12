// The buttons of the strip of a local site, at the door of the main process (channel `localSiteAction`). The interface says which tab the
// strip is under and which button was pressed; neither is trusted. An action runs only for the tab on screen, and only while that tab
// has a strip on screen (the rule the interface draws it from), so that it reaches that tab's own page and its own cookies (the private context or the container of the tab included).

import { activeTab } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { isLocalSiteAction, localStripAddress, localStripPresent } from '@shared/local-site'
import type { RuntimeState, SidebarState, TabItem } from '@shared/model'
import type { DevToolsRequest } from '@shared/devtools-request'
import type { CopyUrlFormat } from '@shared/copy-url'

/** What the strip needs of the browser. */
export interface LocalSiteHost {
  snapshot(): { state: SidebarState; runtime: RuntimeState }
  isTabLocked(tab: Pick<TabItem, 'spaceId'>): boolean
  devTools(request: DevToolsRequest): void
  hardReload(): void
  clearSiteData(): Promise<void>
  copyUrl(format: CopyUrlFormat, address?: string): Promise<void>
  showToast(message: string): void
}

export function runLocalSiteAction(browser: LocalSiteHost, tabId: unknown, action: unknown): void {
  if (!isLocalSiteAction(action)) return
  const { state, runtime } = browser.snapshot()
  const tab = activeTab(state)
  if (!tab || tab.id !== tabId || browser.isTabLocked(tab)) return
  if (!localStripPresent({ settings: state.settings, splits: state.splits, tab, runtime: runtime.tabs[tab.id] })) return
  if (action === 'dev-tools') browser.devTools('tools')
  else if (action === 'reload') browser.hardReload()
  else if (action === 'clear-data')
    void browser.clearSiteData().catch((error: unknown) => {
      console.error('[local-site] cannot clear site data:', error)
      browser.showToast(t('local-site.donnees-non-effacees'))
    })
  // The address as the strip writes it: a name and a password typed before the host are not copied either.
  else void browser.copyUrl('plain', localStripAddress(tab.url)).catch((error: unknown) => console.error('[local-site] cannot copy the address:', error))
}
