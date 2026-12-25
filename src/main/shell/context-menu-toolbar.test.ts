// The menu of a long press on Back or Forward (context-menu-toolbar.ts `navMenuItems`, kind `nav`), and how showMenu (context-menus.ts) opens it: at most the
// 15 nearest pages (MENUS.md § 2.7), drawn by Lucium as a list that is not cut to twelve, and no menu at all, drawn or native, when there is no page to go to.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'

const asked = vi.hoisted(() => ({ drawn: [] as Array<{ items: unknown[]; cap: boolean; at?: unknown }>, drawnAnswer: true, native: [] as unknown[][] }))
vi.mock('electron', async () => {
  const electron = (await import('./ipc-fake.test-support')).fakeElectron()
  // A native menu is recorded when it pops up, with its entries.
  const Menu = { buildFromTemplate: (template: unknown[]) => ({ popup: () => void asked.native.push(template) }), setApplicationMenu: () => {} }
  return new Proxy(electron, { get: (target, prop: string) => (prop === 'Menu' ? Menu : target[prop]) })
})
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
// The view that draws the menus: it says whether it drew one (false: no view in this window, the native menu stands in).
vi.mock('./drawn-context-menu', () => ({ showDrawnTemplate: (_win: unknown, items: unknown[], cap: boolean, at?: unknown) => (asked.drawn.push({ items, cap, at }), asked.drawnAnswer) }))
const { NAV_MENU_MAX, navMenuItems } = await import('./context-menu-toolbar')
const { showMenu } = await import('./context-menus')

/** A history of `count` pages, the nearest first, as Browser.navigationHistory gives it. */
const history = (count: number) => Array.from({ length: count }, (_, i) => ({ index: i, title: `Page ${i + 1}`, url: `https://exemple.fr/${i + 1}` }))

function browserWith(pages: ReturnType<typeof history>) {
  const went: number[] = []
  const browser = fakeBrowser({ navigationHistory: () => pages, goToHistoryIndex: (index: number) => void went.push(index) }).self
  return { browser, went }
}

const state = createInitialState({ now: 1, newId: () => 'id' })
const store = { get: () => state } as never
const win = { isDestroyed: () => false } as never

beforeEach(() => {
  setLanguage('fr')
  asked.drawn = []
  asked.native = []
  asked.drawnAnswer = true
})

describe('the menu of Back and Forward', () => {
  it('lists the 15 nearest pages of a longer history, and goes to the one chosen', () => {
    expect(NAV_MENU_MAX).toBe(15)
    const { browser, went } = browserWith(history(30))
    const items = navMenuItems({ kind: 'nav', id: 'back' }, browser as never)
    expect(items.map((item) => item.label)).toEqual(history(15).map((page) => page.title))
    expect(items[0]!.sublabel).toBe('exemple.fr/1')
    items[14]!.click!({} as never, undefined, {} as never)
    expect(went).toEqual([14])
  })

  it('lists every page of a shorter history', () => {
    expect(navMenuItems({ kind: 'nav', id: 'forward' }, browserWith(history(3)).browser as never)).toHaveLength(3)
  })

  it('opens no menu at all, drawn or native, when there is no page to go to', () => {
    showMenu({ kind: 'nav', id: 'back' }, browserWith([]).browser as never, store, win)
    asked.drawnAnswer = false
    showMenu({ kind: 'nav', id: 'forward' }, browserWith([]).browser as never, store, win)
    expect(asked.drawn).toEqual([])
    expect(asked.native).toEqual([])
  })

  it('is drawn by Lucium as a list, not cut to twelve, and falls back to the native menu where Lucium draws none', () => {
    showMenu({ kind: 'nav', id: 'back' }, browserWith(history(15)).browser as never, store, win)
    expect(asked.drawn.map(({ items, cap }) => [items.length, cap])).toEqual([[15, false]])
    expect(asked.native).toEqual([])

    asked.drawnAnswer = false
    showMenu({ kind: 'nav', id: 'back' }, browserWith(history(2)).browser as never, store, win)
    expect(asked.native.map((items) => items.length)).toEqual([2])
  })
})

describe('the menu « ⋯ » hangs under its button (design of the refonte, T23)', () => {
  const page = { id: 'a', spaceId: state.activeSpaceId, url: 'https://exemple.fr/', title: 'Exemple', pinned: false, createdAt: 1, lastActiveAt: 2 }
  const shown = { get: () => ({ ...state, tabs: [page], activeTabBySpace: { [state.activeSpaceId]: 'a' } }) } as never
  /** The interface zoomed by 2: the button is given in its CSS pixels, the menu is placed in points of the window. */
  const browser = fakeBrowser({ isPrivate: () => false, windowRect: (r: { x: number; y: number; width: number; height: number }) => ({ x: r.x * 2, y: r.y * 2, width: r.width * 2, height: r.height * 2 }) }).self as never
  const button = { x: 600, y: 10, width: 28, height: 28 }

  it('opens 8 px under the button, right edges aligned', () => {
    showMenu({ kind: 'toolbar', id: 'more', anchor: button }, browser, shown, win)
    expect(asked.drawn.map((menu) => menu.at)).toEqual([{ x: 1256, y: 84, align: 'end' }])
  })

  it('opens at the pointer when the request names no usable place', () => {
    showMenu({ kind: 'toolbar', id: 'more' }, browser, shown, win)
    showMenu({ kind: 'toolbar', id: 'more', anchor: { x: 'left', y: 10, width: 28, height: 28 } as never }, browser, shown, win)
    expect(asked.drawn.map((menu) => menu.at)).toEqual([undefined, undefined])
  })
})

describe('the menu of a button of the foot of the sidebar stands above its button', () => {
  const browser = fakeBrowser({ isPrivate: () => false, windowRect: (r: { x: number; y: number; width: number; height: number }) => ({ x: r.x * 2, y: r.y * 2, width: r.width * 2, height: r.height * 2 }) }).self as never
  const button = { x: 12, y: 400, width: 26, height: 26 }

  it('opens 8 px above the button, from its left edge', () => {
    showMenu({ kind: 'part', id: 'archive', anchor: button }, browser, store, win)
    expect(asked.drawn.map((menu) => menu.at)).toEqual([{ x: 24, y: 792, above: true }])
  })

  it('opens at the pointer when the request names no usable place (the header and the row « Nouvel onglet »)', () => {
    showMenu({ kind: 'part', id: 'today' }, browser, store, win)
    showMenu({ kind: 'part', id: 'archive', anchor: { x: 'left', y: 1, width: 1, height: 1 } as never }, browser, store, win)
    expect(asked.drawn.map((menu) => menu.at)).toEqual([undefined, undefined])
  })
})
