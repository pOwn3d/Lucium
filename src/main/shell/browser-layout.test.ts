// What `sync` (browser-layout.ts) does to a menu drawn by Lucium and to the bubble of a hovered link when the tab on screen changes: the menu was drawn for the tab that left, so it closes, in
// this window only; a sync that leaves the same tab on screen leaves the menu open. What `closeIn` does to the menu itself: drawn-menu.test.ts. The methods of
// the shell run on a stand-in (sync-host.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { methodsOf } from './browser-fake.test-support'
import { syncHost } from './sync-host.test-support'

const cursor = vi.hoisted(() => ({ x: 0, y: 0 }))
vi.mock('electron', () => new Proxy({ screen: { getCursorScreenPoint: () => cursor } } as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const { setDrawnMenus } = await import('./drawn-menu')
const { initScrollMemory } = await import('../scroll-memory-store')
const shell = methodsOf(Browser.prototype)

/** The menus drawn by Lucium, as the wiring of the windows sets them: which windows were told to close theirs. */
function drawnMenus() {
  const closedIn: unknown[] = []
  setDrawnMenus({ closeIn: (win: unknown) => void closedIn.push(win) } as never)
  return closedIn
}

afterEach(() => setDrawnMenus(null))

describe('a menu drawn by Lucium when the tab on screen changes', () => {
  it('closes in the window whose tab changed', () => {
    const closedIn = drawnMenus()
    const win = { id: 'this window' }
    // The window showed no tab, or another one, before this sync.
    const host = syncHost(['https://journal.example/'], undefined, { shownTabId: 'another tab', win })
    shell['sync']!.call(host.fake.self)
    expect(closedIn).toEqual([win])
  })

  it('stays open while the same tab stays on screen', () => {
    const closedIn = drawnMenus()
    const host = syncHost(['https://journal.example/'], undefined, { win: { id: 'this window' } })
    shell['sync']!.call(host.fake.self)
    expect(closedIn).toEqual([])
  })
})

describe('the bubble of a hovered link', () => {
  /** A window with one tab on screen whose page is at `PAGE`, the window's content at (100, 50) of the screen. */
  const PAGE = { x: 300, y: 80, width: 1000, height: 700 }
  function hovered(own: Record<string, unknown> = {}) {
    const asked: Array<[string, ...unknown[]]> = []
    const linkBubble = { show: (...args: unknown[]) => void asked.push(['show', ...args]), hide: () => void asked.push(['hide']) }
    const host = syncHost(['https://journal.example/'], (tab, pages) => void pages.set(tab.id, { shownBounds: () => PAGE }), { linkBubble, fullscreenTab: null, pageOut: null, win: { getContentBounds: () => ({ x: 100, y: 50, width: 1600, height: 900 }), isFullScreen: () => false, once: () => {}, on: () => {} }, ...own })
    shell['sync']!.call(host.fake.self)
    asked.length = 0
    return { host, asked, id: host.active()!.id, hover: (id: string, url: string) => shell['hoverLink']!.call(host.fake.self, id, url) }
  }

  it('shows the address of the link under the pointer at the foot of the page on screen, with the pointer in the coordinates of the window', () => {
    const { asked, id, hover } = hovered()
    cursor.x = 400
    cursor.y = 700
    hover(id, 'https://exemple.fr/article')
    expect(asked).toEqual([['show', 'https://exemple.fr/article', PAGE, { x: 300, y: 650 }, undefined]])
  })

  it('goes when the pointer leaves the link, for a tab that is not on screen, and over a page in full screen', () => {
    const { host, asked, id, hover } = hovered()
    hover(id, '')
    // A tab of the window that is not on screen, its page still known.
    host.pages.set('background', { shownBounds: () => PAGE })
    hover('background', 'https://exemple.fr/')
    expect(asked).toEqual([['hide'], ['hide']])
    // The page of the tab on screen holds the window in full screen.
    const full = hovered()
    full.host.fake.self['fullscreenTab'] = full.id
    full.hover(full.id, 'https://exemple.fr/')
    expect(full.asked).toEqual([['hide']])
  })

  it('goes when a page takes the window in full screen', () => {
    const { host, asked, id } = hovered()
    shell['htmlFullscreen']!.call(host.fake.self, id, true)
    expect(asked).toEqual([['hide']])
  })

  it('goes when the tab on screen changes, and stays while it does not', () => {
    const changed = syncHost(['https://journal.example/'], undefined, { shownTabId: 'another tab', win: { id: 'w' } })
    shell['sync']!.call(changed.fake.self)
    expect(changed.fake.names()).toContain('linkBubble.hide')
    const staying = syncHost(['https://journal.example/'], undefined, { win: { id: 'w' } })
    shell['sync']!.call(staying.fake.self)
    expect(staying.fake.names()).not.toContain('linkBubble.hide')
  })
})

describe('the scroll positions when a window synchronizes', () => {
  const URL = 'https://journal.example/'

  /** A window that leads its own group, as the main window and every private window do, over a memory that holds the position of its tab and of a tab it does not have. */
  function synced(isPrivate: boolean) {
    const memory = initScrollMemory(null)
    const host = syncHost([URL], undefined, { win: { id: 'w' }, isPrivate: () => isPrivate, phoneTabs: new Set(), phoneChoices: new Map() })
    host.fake.self['leader'] = host.fake.self
    const own = host.active()!.id
    memory.remember(own, URL, 200)
    memory.remember('a tab it does not have', URL, 400)
    shell['sync']!.call(host.fake.self)
    return { kept: memory.positionFor('a tab it does not have', URL), own: memory.positionFor(own, URL) }
  }

  it('keeps those of the normal tabs when a private window synchronizes', () => {
    expect(synced(true).kept).toBe(400)
  })

  it('forgets those of the closed tabs when a normal window synchronizes', () => {
    expect(synced(false)).toEqual({ kept: undefined, own: 200 })
  })
})
