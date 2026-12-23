// chrome.search and chrome.readingList, on what Lucium already has: the search engine of the person and the "Lire plus tard" list. Every call
// is answered for the profile of the extension that made it (shared/extension-small-apis.ts).

import { isInternalScheme } from '@shared/internal-page'
import { READ_LATER_LIMIT, type ReadLaterItem, type SidebarState } from '@shared/model'
import { knownProfiles, profileSearch } from '@shared/profiles'
import { parseSearchQuery, readingListArgs, readingListEntry, readingListOf, readingListUrl, READING_LIST_ERRORS, sameAddress, searchAddress } from '@shared/extension-small-apis'
import type { ShimCall } from '../engine/types'
import type { Browser } from './browser'
import { shownState } from './lock-state'
import { getLockService } from '../lock-service'

/** `chrome.search.query`: the search is always in front of the person, in the tab the call names or the one they are on. */
export async function searchQuery(browser: Browser, state: SidebarState, requireTab: (tabId: number) => string, windowId: number, { profileId, args }: ShimCall): Promise<void> {
  const query = parseSearchQuery(args[0])
  const url = searchAddress(profileSearch(state.settings, profileId).url, query.text)
  const load = (pageId: string): void => {
    const owner = browser.windows().find((window) => window.ownsPage(pageId)) ?? browser
    const tab = state.tabs.find((item) => item.id === pageId)
    if (tab && owner.isTabLocked(tab)) throw new Error('This tab is locked.')
    const page = browser.pageFor(pageId)
    if (!page) throw new Error('This tab has no page to search in.')
    // A search the person does not see would be one made in their name: the tab comes to the front.
    owner.dispatch({ type: 'tab/select', id: pageId })
    page.loadURL(url)
  }
  if (query.tabId !== undefined) return load(requireTab(query.tabId))
  const current = browser.browserOfWindow(windowId) ?? browser
  const shown = [current, ...browser.windows()].find((window) => window.activeTabFor(profileId) !== null)
  if (!shown) throw new Error('No active browser.')
  if (query.disposition === 'NEW_WINDOW') return void (await browser.openWindowForExtension(url, profileId))
  const tab = shown.activeTabFor(profileId)!
  // A page of Lucium's own is not replaced by a search.
  if (query.disposition === 'NEW_TAB' || isInternalScheme(tab.url)) return void (await shown.openTabForExtension(url, true, profileId))
  load(tab.id)
}

const appLocked = (): boolean => getLockService()?.isAppLocked() === true

/** `chrome.readingList.addEntry`, `removeEntry`, `updateEntry` and `query`. */
export function readingList(browser: Browser, state: () => SidebarState, { profileId, method, args }: ShimCall): unknown {
  if (appLocked()) throw new Error('Lucium: The reading list is not available while Lucium is locked.')
  const info = readingListArgs(method, args[0])
  const visible = (): ReadLaterItem[] => readingListOf(shownState(state(), getLockService()?.view()).readLater, profileId, knownProfiles(state()))
  const url = typeof info['url'] === 'string' ? readingListUrl(info['url']) : undefined
  const title = typeof info['title'] === 'string' ? info['title'] : undefined
  const read = typeof info['hasBeenRead'] === 'boolean' ? info['hasBeenRead'] : undefined
  const held = url === undefined ? undefined : visible().find((item) => sameAddress(item.url, url))
  switch (method) {
    case 'query':
      return visible()
        .filter((item) => (url === undefined || sameAddress(item.url, url)) && (title === undefined || item.title === title) && (read === undefined || (item.read === true) === read))
        .map(readingListEntry)
    case 'addEntry': {
      if (held) throw new Error(READING_LIST_ERRORS.duplicate)
      if (state().readLater.length >= READ_LATER_LIMIT) throw new Error(READING_LIST_ERRORS.full)
      const before = state().readLater.length
      browser.dispatch({ type: 'readlater/put', url: url!, title: title!, read: read!, profileId })
      if (state().readLater.length === before) throw new Error(READING_LIST_ERRORS.unsupportedUrl)
      return undefined
    }
    case 'removeEntry':
      if (!held) throw new Error(READING_LIST_ERRORS.notFound)
      browser.dispatch({ type: 'readlater/remove', id: held.id })
      return undefined
    case 'updateEntry':
      if (title === undefined && read === undefined) throw new Error(READING_LIST_ERRORS.noUpdate)
      if (!held) throw new Error(READING_LIST_ERRORS.notFound)
      browser.dispatch({ type: 'readlater/update', id: held.id, ...(title !== undefined ? { title } : {}), ...(read !== undefined ? { read } : {}) })
      return undefined
    default:
      throw new Error(`chrome.readingList.${method} is not provided.`)
  }
}

/** What changed in the list each profile sees between two states, as the events of `chrome.readingList`. */
export function readingListChanges(before: SidebarState, after: SidebarState): Array<{ profileId: string; event: 'onEntryAdded' | 'onEntryRemoved' | 'onEntryUpdated'; item: ReadLaterItem }> {
  if (before.readLater === after.readLater) return []
  const profiles = knownProfiles(after)
  return profiles.flatMap((profileId) => {
    const old = new Map(readingListOf(before.readLater, profileId, profiles).map((item) => [item.id, item]))
    const now = readingListOf(after.readLater, profileId, profiles)
    const changes: ReturnType<typeof readingListChanges> = []
    for (const item of now) {
      const was = old.get(item.id)
      old.delete(item.id)
      if (!was) changes.push({ profileId, event: 'onEntryAdded', item })
      // A page moved to a folder of the list is the same entry for an extension.
      else if (was.title !== item.title || was.read !== item.read || was.url !== item.url) changes.push({ profileId, event: 'onEntryUpdated', item })
    }
    for (const item of old.values()) changes.push({ profileId, event: 'onEntryRemoved', item })
    return changes
  })
}
