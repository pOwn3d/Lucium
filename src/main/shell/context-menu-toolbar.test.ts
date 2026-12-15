// The menu of a long press on Back or Forward (context-menu-toolbar.ts `navMenuItems`, kind `nav`), and how showMenu (context-menus.ts) opens it: at most the
// 15 nearest pages (MENUS.md § 2.7), drawn by Lucium as a list that is not cut to twelve, and no menu at all, drawn or native, when there is no page to go to.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'

const asked = vi.hoisted(() => ({ drawn: [] as Array<{ items: unknown[]; cap: boolean }>, drawnAnswer: true, native: [] as unknown[][] }))
vi.mock('electron', async () => {
  const electron = (await import('./ipc-fake.test-support')).fakeElectron()
  // A native menu is recorded when it pops up, with its entries.
  const Menu = { buildFromTemplate: (template: unknown[]) => ({ popup: () => void asked.native.push(template) }), setApplicationMenu: () => {} }
  return new Proxy(electron, { get: (target, prop: string) => (prop === 'Menu' ? Menu : target[prop]) })
})
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
// The view that draws the menus: it says whether it drew one (false: no view in this window, the native menu stands in).
vi.mock('./drawn-context-menu', () => ({ showDrawnTemplate: (_win: unknown, items: unknown[], cap: boolean) => (asked.drawn.push({ items, cap }), asked.drawnAnswer) }))
const { NAV_MENU_MAX, extensionsMenuItems, navMenuItems } = await import('./context-menu-toolbar')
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

describe('the menu of the extensions button', () => {
  const ID_A = 'abcdefghijklmnopabcdefghijklmnop'
  const ID_B = 'ponmlkjihgfedcbaponmlkjihgfedcba'
  const browser = fakeBrowser({ snapshot: () => ({ extensions: [{ id: ID_A, name: 'Alpha' }, { id: ID_B, name: 'Beta' }] }) }).self
  type Item = { type?: string; label?: string; heading?: boolean; enabled?: boolean; iconUrl?: string; glyph?: string; submenu?: unknown[] }
  const labels = (items: ReadonlyArray<{ type?: string; label?: string }>): string[] => items.map((item) => (item.type === 'separator' ? '──' : (item.label ?? '')))

  it('is a block named « Extensions », the pin entry and « Gérer les extensions… » after a rule, each with its icon', () => {
    const items = extensionsMenuItems({ kind: 'extensions', id: 'overflow', hidden: [ID_A] }, browser as never, store) as unknown as Item[]
    expect(labels(items)).toEqual(['Extensions', 'Alpha', '──', 'Épingler à la barre d’outils', '──', 'Gérer les extensions…'])
    expect(items[0]).toMatchObject({ heading: true, enabled: false })
    expect(items[1]!.iconUrl).toMatch(/^crx:\/\/extension-icon\//)
    expect([items[3]!.glyph, items[5]!.glyph]).toEqual(['pin', 'settings'])
    expect(items[3]!.submenu).toHaveLength(2)
  })

  it('has no title over nothing: with no extension hidden it starts with the pin entry', () => {
    const items = extensionsMenuItems({ kind: 'extensions', id: 'overflow', hidden: [] }, browser as never, store)
    expect(labels(items)).toEqual(['Épingler à la barre d’outils', '──', 'Gérer les extensions…'])
  })
})
