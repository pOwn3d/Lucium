// The events of a page are made once, when the page is created. What they do later is about the tab as it is then: the site it shows now and the
// space it is in now, not those it started with. The real methods of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const FIRST = 'https://premier.example/page'
const SECOND = 'https://second.example/autre'

/** A page created while its tab was on `FIRST` in the first space; the tab has since gone to `SECOND` and been moved to another space. */
function movedTab({ privateWindow = false, privateTab = false, littleOpener = null as ((url: string) => void) | null, listed = '' } = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: FIRST }, ctx)
  if (privateTab) state = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, private: true })) }
  const created = state.tabs.find((tab) => tab.url === FIRST)!
  const dispatched: Action[] = []
  const opened: OverlayRequest[] = []
  const fake = fakeBrowser({
    store: { get: () => state },
    dispatch: (action: Action) => void dispatched.push(action),
    openOverlay: (request: OverlayRequest) => void opened.push(request),
    isPrivate: () => privateWindow,
    littleOpener,
    windowBounds: () => undefined,
    visible: new Set([created.id]),
    blankTabs: { applyFromTab: (_id: string, _url: string, _byPage: boolean, open: () => void) => open(), closeOpenedBy: () => undefined },
    openedBy: (_who: string, open: () => void) => open(),
    treeParent: () => ({}),
    searchTemplateFor: () => 'https://recherche.example/?q=%s',
    tabNow: shell['tabNow'],
    inheritedContainer: shell['inheritedContainer'],
    openTabFromPage: shell['openTabFromPage'],
    keepReadProgress: shell['keepReadProgress'],
    readerThemesFor: shell['readerThemesFor'],
    changeReaderTheme: shell['changeReaderTheme']
  })
  if (listed) state = { ...state, readLater: [{ id: 'r1', url: listed, title: 'Article', savedAt: 1 }] }
  const events = shell['pageEvents']!.call(fake.self, created) as PageEvents
  const elsewhere = { ...state.spaces[0]!, id: 'space-elsewhere', name: 'Ailleurs' }
  state = { ...state, spaces: [...state.spaces, elsewhere], tabs: state.tabs.map((tab) => (tab.id === created.id ? { ...tab, url: SECOND, title: 'Second site', spaceId: elsewhere.id } : tab)) }
  return { events, created, dispatched, opened, elsewhere }
}

describe('what a page asks for after its tab moved on', () => {
  it('how far its reader was scrolled is kept for the entry of the reading list it shows now', () => {
    const w = movedTab({ listed: SECOND })
    w.events.readProgress!(0.5)
    expect(w.dispatched).toEqual([{ type: 'readlater/progress', url: SECOND, profileId: 'default', percent: 50 }])
  })

  it('a reading theme chosen in its reader is kept for the profile of the tab', () => {
    const w = movedTab()
    expect(w.events.readerThemes!()).toEqual({ themes: [], editable: true, chosen: 'auto' })
    w.events.readerThemeChanged!({ kind: 'choose', ref: 'sepia' })
    expect(w.dispatched).toEqual([{ type: 'settings/update', patch: { readerThemeByProfile: { default: 'sepia' } } }])
  })

  it('a private tab or window reads with the themes and keeps nothing', () => {
    for (const w of [movedTab({ privateTab: true }), movedTab({ privateWindow: true })]) {
      expect(w.events.readerThemes!()).toEqual({ themes: [], editable: false })
      w.events.readerThemeChanged!({ kind: 'choose', ref: 'sepia' })
      expect(w.dispatched).toEqual([])
    }
  })

  it('« Créer un raccourci pour ce site » is for the site the tab shows now', () => {
    const w = movedTab()
    w.events.createShortcut!()
    expect(w.opened).toEqual([{ panel: 'shortcut', url: SECOND, title: 'Second site' }])
  })

  it('a link that opens a tab opens it in the space the tab is in now', () => {
    const w = movedTab()
    w.events.openWindow('https://lien.example/', 'foreground')
    expect(w.dispatched).toHaveLength(1)
    expect(w.dispatched[0]).toMatchObject({ type: 'tab/open', url: 'https://lien.example/', spaceId: w.elsewhere.id })
    expect(w.created.spaceId).not.toBe(w.elsewhere.id)
  })

  it('a search for the selected text opens in the space the tab is in now', () => {
    const w = movedTab()
    w.events.searchSelection('chats')
    expect(w.dispatched).toHaveLength(1)
    expect(w.dispatched[0]).toMatchObject({ type: 'tab/open', url: 'https://recherche.example/?q=chats', spaceId: w.elsewhere.id })
  })

  it('a page whose tab is gone from the state still answers with the tab it was created for', () => {
    const w = movedTab()
    const gone = { ...w.created, id: 'tab-gone' }
    expect(shell['tabNow']!.call({ store: { get: () => ({ tabs: [] }) } }, gone)).toBe(gone)
  })
})

// The button « Ouvrir en mini-fenêtre » of an error page asks this before it uses the mini window, which browses normally.
describe('an address a private page asks to open in a mini window', () => {
  it('opens in a tab of the private window, or in a private tab', () => {
    for (const [options, flag] of [[{ privateWindow: true }, {}], [{ privateTab: true }, { private: true }]] as const) {
      const w = movedTab(options)
      expect(w.events.keptPrivate!('https://absent.example/')).toBe(true)
      expect(w.dispatched).toHaveLength(1)
      expect(w.dispatched[0]).toMatchObject({ type: 'tab/open', url: 'https://absent.example/', ...flag })
    }
  })

  it('opens nothing for an address that is no web page, and leaves an ordinary page to its mini window', () => {
    const secret = movedTab({ privateWindow: true })
    expect(secret.events.keptPrivate!('file:///etc/hosts')).toBe(true)
    expect(secret.dispatched).toEqual([])
    const plain = movedTab()
    expect(plain.events.keptPrivate!('https://absent.example/')).toBe(false)
    expect(plain.dispatched).toEqual([])
  })
})

describe('« Ouvrir dans une mini-fenêtre » in the menu of a link of a private page', () => {
  it('opens a private tab, or a tab of the private window, and no mini window', () => {
    for (const [options, flag] of [[{ privateWindow: true }, {}], [{ privateTab: true }, { private: true }]] as const) {
      const littleOpener = vi.fn()
      const w = movedTab({ ...options, littleOpener })
      w.events.openWindow('https://lien.example/', 'little')
      expect(littleOpener).not.toHaveBeenCalled()
      expect(w.dispatched).toHaveLength(1)
      expect(w.dispatched[0]).toMatchObject({ type: 'tab/open', url: 'https://lien.example/', background: false, ...flag })
    }
  })
})
