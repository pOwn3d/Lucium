// The menus of the sidebar and of the toolbar drawn by Lucium (drawn-context-menu.ts): a template of the system's menu turned into drawn entries (shortcut,
// danger, a block's title as a separator, « Partager » kept through the system's share menu), cut to twelve with « Fermer l'onglet » left on the first
// level and no submenu in « Plus », and shown at the pointer with the keyboard given back to the interface. Nothing here opens a window.

import { describe, expect, it, vi } from 'vitest'
import { formatAcceleratorFor } from '@shared/platform'
import { MORE_MENU_ID, PAGE_MENU_LIMIT, type DrawnEntry } from '@shared/page-menu'
import type { DrawnPageMenu } from '../engine/types'

// The window in front, and the contents Electron would name (macOS: maybe a hidden tab).
const focus = vi.hoisted(() => ({ window: null as unknown, electrons: null as unknown }))
const holder = vi.hoisted(() => ({ menus: null as null | { show: (win: unknown, menu: DrawnPageMenu) => boolean } }))

vi.mock('electron', () => {
  // What the modules around read of Electron at their loading is inert; the pointer is where the test puts it.
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = {
    screen: { getCursorScreenPoint: () => ({ x: 350, y: 260 }) },
    BrowserWindow: { getFocusedWindow: () => focus.window },
    BaseWindow: { getFocusedWindow: () => null, getAllWindows: () => [] },
    webContents: { getFocusedWebContents: () => focus.electrons }
  }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('./menu-icons', () => ({ menuIcon: () => null }))
vi.mock('./share-menu', () => ({ popupShareMenu: vi.fn(), hasShareMenu: () => true }))
vi.mock('./drawn-menu', () => ({ drawnMenus: () => holder.menus }))

const { drawnTemplate, showDrawnTemplate, templateSource } = await import('./drawn-context-menu')
const { entry, firstLevel } = await import('./context-menu-kit')

const labels = (entries: readonly DrawnEntry[]): Array<string | undefined> => entries.map((one) => (one.type === 'separator' ? '──' : one.label))
const deps = { platform: 'darwin' as const, share: vi.fn() }

describe('an entry of a template, drawn', () => {
  it('keeps its shortcut written for the system, says it is dangerous, and leaves out what the system would hide', () => {
    const source = templateSource(entry('close', { label: 'Fermer l’onglet', accelerator: 'CmdOrCtrl+W', click: vi.fn() }, true), deps)
    expect(source).toMatchObject({ label: 'Fermer l’onglet', shortcut: formatAcceleratorFor('CmdOrCtrl+W', 'darwin'), danger: true })
    expect(templateSource({ label: 'Caché', visible: false, click: vi.fn() }, deps)).toBeNull()
  })

  it('carries the icon of an extension entry to the drawn entry, and drops an address the view may not load', () => {
    const id = 'abcdefghijklmnopabcdefghijklmnop'
    const icon = `crx://extension-icon/${id}/32/2?partition=persist%3Aprofile-default`
    const entries = drawnTemplate([{ label: 'Alpha', type: 'checkbox', checked: true, iconUrl: icon, click: vi.fn() }, { label: 'Beta', iconUrl: 'https://example.org/i.png', click: vi.fn() }], deps, new Map(), true)
    expect(entries[0]).toMatchObject({ label: 'Alpha', type: 'checkbox', checked: true, iconUrl: icon })
    expect(entries[1]).not.toHaveProperty('iconUrl')
  })

  it('carries a heading and an icon of the family from the template to the drawn entry', () => {
    const entries = drawnTemplate([{ label: 'Extensions', enabled: false, heading: true }, { label: 'Gérer les extensions…', glyph: 'settings', click: vi.fn() }], deps, new Map(), false)
    expect(entries).toMatchObject([{ type: 'title', label: 'Extensions' }, { label: 'Gérer les extensions…', icon: 'settings' }])
  })

  it('opens the system’s share menu for « Partager », which cannot be drawn', () => {
    const share = vi.fn()
    const actions = new Map<string, () => void>()
    const [drawn] = drawnTemplate([{ label: 'Partager', role: 'shareMenu', sharingItem: { urls: ['https://example.org/'] } }], { platform: 'darwin', share }, actions, true)
    actions.get(drawn!.id)?.()
    expect(share).toHaveBeenCalledWith({ urls: ['https://example.org/'] })
  })

  it('draws the title of a block as a separator: a menu has no group title (MENUS.md, rule 2)', () => {
    const entries = drawnTemplate([{ label: 'A', click: vi.fn() }, { type: 'header', label: 'Organiser' }, { label: 'B', click: vi.fn() }], deps, new Map(), true)
    expect(labels(entries)).toEqual(['A', '──', 'B'])
  })
})

describe('a menu of the sidebar, cut to twelve', () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => ({ label: `Entry ${i + 1}`, click: vi.fn() }))

  it('keeps « Fermer l’onglet » on the first level, with the entries that open a submenu, and puts no submenu into « Plus »', () => {
    const template = [
      ...many(14),
      { label: 'Déplacer vers l’espace', submenu: [{ label: 'Travail', click: vi.fn() }] },
      { type: 'separator' as const },
      firstLevel(entry('close', { label: 'Fermer l’onglet', click: vi.fn() }, true))
    ]
    const entries = drawnTemplate(template, deps, new Map(), true)
    const first = entries.filter((one) => one.type !== 'separator' && one.id !== MORE_MENU_ID)
    expect(first).toHaveLength(PAGE_MENU_LIMIT)
    expect(labels(first)).toContain('Fermer l’onglet')
    expect(labels(first)).toContain('Déplacer vers l’espace')
    const more = entries.find((one) => one.id === MORE_MENU_ID)!
    expect(more.submenu!.some((one) => one.submenu !== undefined)).toBe(false)
    expect(labels(more.submenu!)).toEqual(['Entry 11', 'Entry 12', 'Entry 13', 'Entry 14'])
  })

  it('leaves a list (the pages behind Back) whole', () => {
    const entries = drawnTemplate(many(15), deps, new Map(), false)
    expect(entries).toHaveLength(15)
    expect(entries.some((one) => one.id === MORE_MENU_ID)).toBe(false)
  })
})

describe('showing a template drawn by Lucium', () => {
  const window = () => ({ isDestroyed: () => false, getContentBounds: () => ({ x: 300, y: 200, width: 1200, height: 800 }), webContents: { focus: vi.fn() } })

  it('answers false without the view of the menus: the system’s menu is shown instead', () => {
    holder.menus = null
    expect(showDrawnTemplate(window() as never, [{ label: 'A', click: vi.fn() }], true)).toBe(false)
  })

  it('opens at the pointer, in the window’s coordinates, and gives the keyboard back to the interface before the entry acts', () => {
    let shown: DrawnPageMenu | null = null
    holder.menus = { show: (_win, menu) => ((shown = menu), true) }
    const win = window()
    const order: string[] = []
    win.webContents.focus.mockImplementation(() => void order.push('focus'))
    expect(showDrawnTemplate(win as never, [{ label: 'A', click: () => void order.push('run') }], true)).toBe(true)
    const menu = shown! as DrawnPageMenu
    expect(menu.at).toEqual({ x: 50, y: 60 })
    menu.choose(menu.entries[0]!.id)
    expect(order).toEqual(['focus', 'run'])
    menu.dismissed()
    expect(win.webContents.focus).toHaveBeenCalledTimes(2)
  })

  it('gives the keyboard back to the page on screen, never to a hidden tab that says it is focused (macOS)', () => {
    let shown: DrawnPageMenu | null = null
    holder.menus = { show: (_win, menu) => ((shown = menu), true) }
    const contents = (focused: boolean) => ({ isFocused: () => focused, isDestroyed: () => false, focus: vi.fn() })
    const hidden = contents(true)
    const page = contents(true)
    focus.electrons = hidden
    const platform = process.platform
    Object.defineProperty(process, 'platform', { value: 'darwin' })
    try {
      for (const onScreen of [[{ webContents: page, children: [] }], []]) {
        const win = { ...window(), webContents: { ...contents(false) } }
        focus.window = { isDestroyed: () => false, webContents: win.webContents, contentView: { children: onScreen } }
        showDrawnTemplate(win as never, [{ label: 'A', click: vi.fn() }], true)
        ;(shown! as DrawnPageMenu).dismissed()
        // Nothing on screen had the keyboard: the interface takes it, as for a menu nobody asked for.
        expect(win.webContents.focus).toHaveBeenCalledTimes(onScreen.length ? 0 : 1)
      }
    } finally {
      Object.defineProperty(process, 'platform', { value: platform })
      focus.window = null
      focus.electrons = null
    }
    expect(page.focus).toHaveBeenCalledTimes(1)
    expect(hidden.focus).not.toHaveBeenCalled()
  })
})
