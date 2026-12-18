// What « Open in a split view » does in a tab (the menu: engine/electron-page-split-link.test.ts): the real events of a tab (`Browser.pageEvents`)
// and the real reducer, on a stand-in of the shell.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { createInitialState, reduce, splitFor, type Action } from '@shared/sidebar'

vi.mock('electron', async () => (await import('../engine/electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

const { Browser } = await import('./browser')
const methods = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const LINK = 'https://autre.example/article'

function shellWith(panes: number) {
  let n = 0
  const ctx = { now: 1, newId: () => `id-${++n}` }
  let state = createInitialState(ctx)
  const run = (action: Action): void => void (state = reduce(state, action, ctx))
  for (let i = 0; i < Math.max(panes, 1); i++) run({ type: 'tab/open', url: `https://site.example/${i}` })
  const ids = state.tabs.map((tab) => tab.id)
  for (const id of ids.slice(1)) run({ type: 'split/create', tabId: ids[0]!, withTabId: id })
  run({ type: 'tab/select', id: ids[0]! })
  const showToast = vi.fn()
  const shell = {
    store: { get: () => state },
    dispatch: run,
    showToast,
    isPrivate: () => false,
    blankTabs: { applyFromTab: (_id: string, _url: string, _byPage: boolean, open: () => void) => open() },
    openedBy: (_who: string, open: () => void) => open(),
    treeParent: () => ({}),
    tabNow: methods['tabNow'],
    inheritedContainer: methods['inheritedContainer'],
    openTabFromPage: methods['openTabFromPage'],
    openLinkInSplit: methods['openLinkInSplit']
  }
  const tab = state.tabs.find((item) => item.id === ids[0])!
  const events = methods['pageEvents']!.call(shell, tab, () => true) as { openWindow: (url: string, disposition: string) => void; canOpenInSplit: () => boolean }
  return { events, ids, showToast, state: () => state }
}

describe('a link opened in a split view', () => {
  it('is a new tab beside the tab on screen, which stays the selected one', () => {
    const w = shellWith(1)
    expect(w.events.canOpenInSplit()).toBe(true)
    w.events.openWindow(LINK, 'split')
    const opened = w.state().tabs.find((tab) => tab.url === LINK)!
    expect(splitFor(w.state(), w.ids[0]!)?.tabIds).toEqual([w.ids[0], opened.id])
    expect(w.state().activeTabBySpace[w.state().activeSpaceId]).toBe(w.ids[0])
    expect(w.showToast).not.toHaveBeenCalled()
  })

  it('joins a split view after its panes, without moving them', () => {
    const w = shellWith(3)
    w.events.openWindow(LINK, 'split')
    const opened = w.state().tabs.find((tab) => tab.url === LINK)!
    expect(splitFor(w.state(), w.ids[0]!)?.tabIds).toEqual([...w.ids, opened.id])
  })

  it('opens nothing when the split view has four panes, and says why', () => {
    const w = shellWith(4)
    const before = w.state()
    w.events.openWindow(LINK, 'split')
    expect(w.state()).toBe(before)
    expect(w.showToast).toHaveBeenCalledWith(t('split-drop.quatre-volets-au-plus'))
  })
})
