// What the layout of a window asks of macOS at each pass: the layout runs at every change of the state, so
// the traffic lights are given only when they change, and the views on top of the pages are reordered only when they are not in order already.
// The methods of the shell run on a stand-in (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { MENU_BAR_HEIGHT, PANE_BAR_HEIGHT, TOOLBAR_BAR_HEIGHT } from '@shared/ipc'
import type { Settings, SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { CONTROLS_SYMBOL } from '@shared/window-controls'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const platform = vi.hoisted(() => ({ given: [] as unknown[], answers: true, controls: true, overlays: [] as unknown[], popups: [] as unknown[], menu: null as unknown, menuBar: false, focused: null as unknown }))

// The application menu is what the electron stand-in hands out (`Menu.getApplicationMenu`); everything else it is asked for is an empty object.
vi.mock('electron', () => new Proxy({ Menu: { getApplicationMenu: () => platform.menu }, webContents: { getFocusedWebContents: () => platform.focused }, BrowserWindow: { getFocusedWindow: () => null }, BaseWindow: { getFocusedWindow: () => null, getAllWindows: () => [] }, screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) } } as Record<string, unknown>, { get: (target, name: string) => target[name] ?? {} }))
vi.mock('../platform', () => ({
  currentPlatform: () => ({
    facts: { controlsOverlay: platform.controls, drawnMenuBar: platform.menuBar },
    syncTrafficLights: (_win: unknown, lights: unknown) => {
      platform.given.push(lights)
      return platform.answers
    },
    syncControlsOverlay: (_win: unknown, overlay: unknown) => {
      platform.overlays.push(overlay)
      return platform.answers
    }
  })
}))
const { Browser } = await import('./browser')
const { setDrawnMenus } = await import('./drawn-menu')
const shell = methodsOf(Browser.prototype)

describe('the traffic lights of a window', () => {
  it('are given to the window only when they change', () => {
    platform.given.length = 0
    let lights = { visible: true, position: { x: 12, y: 16 } }
    const fake = fakeBrowser({ trafficLightsGiven: '', trafficLights: () => lights, win: {} })
    const sync = () => shell['syncTrafficLights']!.call(fake.self)
    sync()
    sync()
    expect(platform.given).toEqual([lights])
    lights = { visible: true, position: { x: 17, y: 21 } }
    sync()
    lights = { visible: false, position: { x: 17, y: 21 } }
    sync()
    sync()
    expect(platform.given).toHaveLength(3)
  })

  it('are asked again on a system that has none to give (the platform says it did nothing)', () => {
    platform.given.length = 0
    platform.answers = false
    const lights = { visible: true, position: { x: 12, y: 16 } }
    const fake = fakeBrowser({ trafficLightsGiven: '', trafficLights: () => lights, win: {} })
    shell['syncTrafficLights']!.call(fake.self)
    shell['syncTrafficLights']!.call(fake.self)
    expect(platform.given).toHaveLength(2)
    platform.answers = true
  })
})

describe('the buttons of the system over the right end of a window (Windows)', () => {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId

  /** A window with a page on screen, in a dark or light scheme, its settings changed by `settings`. The page's own colour does not tint the bar. */
  function windowOn(o: { settings?: Partial<Settings>; split?: boolean; dark?: boolean; private?: boolean; sidebar?: { right: boolean; docked: boolean } } = {}) {
    const tab = { id: 'a', spaceId, url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
    const state = {
      ...base,
      tabs: [tab, { ...tab, id: 'b' }],
      activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: 'a' },
      splits: o.split ? [{ id: 'sp', tabIds: ['a', 'b'], orientation: 'horizontal', ratios: [0.5, 0.5] }] : [],
      settings: { ...base.settings, ...o.settings }
    } as unknown as SidebarState
    return fakeBrowser({
      controlsOverlayGiven: '',
      store: { get: () => state },
      runtime: { tabs: { a: {} }, canGoBack: false, canGoForward: false },
      systemDark: o.dark ?? true,
      placement: () => o.sidebar ?? { right: false, docked: false },
      k: () => 1,
      isPrivate: () => o.private === true,
      win: {}
    })
  }
  const sync = (fake: ReturnType<typeof windowOn>) => shell['syncControlsOverlay']!.call(fake.self)
  const given = () => platform.overlays as Array<{ color: string; symbolColor: string; height: number }>
  const reset = () => {
    platform.overlays.length = 0
    platform.controls = true
    platform.answers = true
  }

  it('are given to the window only when they change: the layout runs at every change of the state', () => {
    reset()
    const fake = windowOn()
    sync(fake)
    sync(fake)
    expect(given()).toHaveLength(1)
    fake.self['systemDark'] = false
    sync(fake)
    sync(fake)
    expect(given()).toHaveLength(2)
  })

  it('cover the border above the toolbar and the toolbar, and follow the border the user chose', () => {
    reset()
    sync(windowOn())
    sync(windowOn({ settings: { windowBorder: 0 } }))
    sync(windowOn({ settings: { windowBorder: 24 } }))
    expect(given().map((o) => o.height)).toEqual([10 + TOOLBAR_BAR_HEIGHT, TOOLBAR_BAR_HEIGHT, 24 + TOOLBAR_BAR_HEIGHT])
  })

  it('read on the bar of the theme: dark ink over a light window, light ink over a dark one, whatever colour the page declares', () => {
    reset()
    sync(windowOn({ dark: false }))
    sync(windowOn({ dark: true }))
    // A white page in a dark window: the bar stays dark, so the ink stays light.
    const white = windowOn({ dark: true })
    white.self['runtime'] = { tabs: { a: { color: '#ffffff' } }, canGoBack: false, canGoForward: false }
    sync(white)
    expect(given().map((o) => o.symbolColor)).toEqual([CONTROLS_SYMBOL.onLight, CONTROLS_SYMBOL.onDark, CONTROLS_SYMBOL.onDark])
  })

  it('read in light ink on a private window: its bar is blue in both schemes', () => {
    reset()
    sync(windowOn({ dark: false, private: true }))
    expect(given().map((o) => o.symbolColor)).toEqual([CONTROLS_SYMBOL.onDark])
  })

  it('read on the window itself when the toolbar is hidden, and on the dark strips of a split view', () => {
    reset()
    sync(windowOn({ settings: { showToolbar: false }, dark: false }))
    sync(windowOn({ split: true, dark: false }))
    expect(given().map((o) => o.symbolColor)).toEqual([CONTROLS_SYMBOL.onLight, CONTROLS_SYMBOL.onLight])
  })

  it('read on the space, not on the bar, when the sidebar is shown at the right: the buttons are over the sidebar then', () => {
    reset()
    // A light window with a private (blue) bar: the bar asks for light ink, the sidebar (the space, light here) for dark ink.
    const pale = { dark: false, private: true }
    sync(windowOn({ ...pale, sidebar: { right: true, docked: false } }))
    sync(windowOn({ ...pale, sidebar: { right: true, docked: false }, settings: { sidebarVisible: false } }))
    sync(windowOn({ ...pale, sidebar: { right: true, docked: true } }))
    sync(windowOn({ ...pale, sidebar: { right: false, docked: false } }))
    expect(given().map((o) => o.symbolColor)).toEqual([CONTROLS_SYMBOL.onLight, CONTROLS_SYMBOL.onDark, CONTROLS_SYMBOL.onDark, CONTROLS_SYMBOL.onDark])
  })

  it('cover the bars of the panes in a split view: their row is lower than the toolbar', () => {
    reset()
    sync(windowOn({ split: true }))
    expect(given().map((o) => o.height)).toEqual([10 + PANE_BAR_HEIGHT])
  })

  it('are asked again on a system that did nothing with them (the platform says so), and not at all where there are none', () => {
    reset()
    platform.answers = false
    const fake = windowOn()
    sync(fake)
    sync(fake)
    expect(given()).toHaveLength(2)
    reset()
    platform.controls = false
    sync(windowOn())
    expect(given()).toHaveLength(0)
  })
})

describe('the page card under the row above it', () => {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId

  /** The top of the page card of a window with a page on screen, alone or in a split view. */
  function stageY(split: boolean, showMenuBar = false, more: Record<string, unknown> = {}): number {
    const tab = { id: 'a', spaceId, url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
    const state = {
      ...base,
      tabs: [tab, { ...tab, id: 'b' }],
      activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: 'a' },
      settings: { ...base.settings, showMenuBar, windowsMenuBar: false, ...more },
      splits: split ? [{ id: 'sp', tabIds: ['a', 'b'], orientation: 'horizontal', ratios: [0.5, 0.5] }] : []
    } as unknown as SidebarState
    const fake = fakeBrowser({
      win: { getContentBounds: () => ({ x: 0, y: 0, width: 1360, height: 860 }) },
      store: { get: () => state },
      placement: () => ({ right: false, docked: false }),
      k: () => 1,
      dockWidth: () => null,
      cardLeft: (_visible: boolean, left: number) => left,
      toolbarLine: () => false
    })
    return (shell['frame']!.call(fake.self) as { stage: { y: number } }).stage.y
  }

  it('starts under the toolbar, and in a split view right under the bars of the panes, which are lower', () => {
    expect([stageY(false), stageY(true)]).toEqual([10 + TOOLBAR_BAR_HEIGHT, 10 + PANE_BAR_HEIGHT])
  })

  // Windows: the bare strip the buttons need without a toolbar is the menu bar's row itself, not a second one under it.
  it('gives the menu bar of Windows one row, with the toolbar or without it', () => {
    const controls = platform.controls
    platform.controls = true
    platform.menuBar = true
    try {
      expect(stageY(false, false, { windowsMenuBar: true })).toBe(10 + MENU_BAR_HEIGHT + TOOLBAR_BAR_HEIGHT)
      expect(stageY(false, false, { windowsMenuBar: true, showToolbar: false })).toBe(10 + MENU_BAR_HEIGHT)
      expect(stageY(false, false, { showToolbar: false })).toBe(10 + TOOLBAR_BAR_HEIGHT)
    } finally {
      platform.controls = controls
      platform.menuBar = false
    }
  })

  // Without that row the view of the page would lie over the menu bar the window draws.
  it('leaves a row for the menu bar where the window draws one (Linux)', () => {
    const controls = platform.controls
    platform.menuBar = true
    platform.controls = false
    try {
      expect(stageY(false, true)).toBe(10 + MENU_BAR_HEIGHT + TOOLBAR_BAR_HEIGHT)
      expect(stageY(false)).toBe(10 + TOOLBAR_BAR_HEIGHT)
    } finally {
      platform.menuBar = false
      platform.controls = controls
    }
  })
})

describe('a wide sidebar in a narrow window', () => {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const state = { ...base, settings: { ...base.settings, sidebarWidth: 420 } } as SidebarState

  /** The page card of a window `width` points wide with the interface zoomed `k` times, a panel of 360 docked or not. */
  function stage(width: number, k: number, dock: number | null, windowBorder = 10): { x: number; width: number } {
    const fake = fakeBrowser({
      win: { getContentBounds: () => ({ x: 0, y: 0, width, height: 400 * k }) },
      store: { get: () => ({ ...state, settings: { ...state.settings, windowBorder } }) },
      placement: () => ({ right: false, docked: false }),
      k: () => k,
      dockWidth: () => dock,
      cardLeft: (_visible: boolean, left: number) => left,
      toolbarLine: () => false
    })
    return (shell['frame']!.call(fake.self) as { stage: { x: number; width: number } }).stage
  }

  it('is drawn narrower, so that the toolbar keeps its room beside a docked panel', () => {
    expect(stage(600, 1, 360)).toMatchObject({ x: 200, width: 120 })
    expect(stage(1200, 2, 360)).toMatchObject({ x: 400, width: 240 })
  })

  it('is narrowed by the window border that is set, not the default one', () => {
    expect(stage(600, 1, 360, 20)).toMatchObject({ x: 200, width: 120 })
  })

  it('keeps its chosen width where the window holds it', () => {
    expect(stage(1440, 1, 360).x).toBe(420)
  })
})

describe('the menu of the application opened from the button ☰', () => {
  const popupOn = (bounds: { width: number; height: number }, anchor: unknown, k = 1) => {
    platform.popups.length = 0
    platform.menu = { popup: (options: unknown) => void platform.popups.push(options) }
    const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, ...bounds }) }
    const toCss = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x / k, y: b.y / k, width: b.width / k, height: b.height / k })
    const fromCss = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x * k, y: b.y * k, width: b.width * k, height: b.height * k })
    const answer = shell['popupAppMenu']!.call(fakeBrowser({ win, toCss, fromCss }).self, anchor)
    return { answer, win }
  }

  it('opens at the point of the button, in the window', () => {
    const { answer, win } = popupOn({ width: 1360, height: 860 }, { x: 14.2, y: 42 })
    expect(answer).toBe(true)
    expect(platform.popups).toEqual([{ window: win, x: 14, y: 42 }])
  })

  it('scales the point with the zoom of the interface: the button is drawn in CSS pixels, the menu opens in points', () => {
    expect(popupOn({ width: 1700, height: 1000 }, { x: 40, y: 50 }, 1.25).answer).toBe(true)
    expect(platform.popups).toMatchObject([{ x: 50, y: 63 }])
  })

  it('opens nothing for a point outside the window, or not a point: the interface is not trusted', () => {
    for (const bad of [{ x: -1, y: 0 }, { x: 5000, y: 10 }, { x: 'a', y: 1 }, null, 'x']) {
      expect(popupOn({ width: 1360, height: 860 }, bad).answer, JSON.stringify(bad)).toBe(false)
      expect(platform.popups).toEqual([])
    }
  })

  // « Copier » of the menu acts on who has the keyboard: the page takes it back from the title or the button that was clicked, unless a field had it.
  it('gives the page the keyboard before it opens, and leaves it to a field of the interface', () => {
    const focused: string[] = []
    platform.menu = { popup: () => undefined }
    const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) }
    const ident = (b: unknown) => b
    const host = fakeBrowser({ win, toCss: ident, fromCss: ident, activePage: () => ({ focus: () => focused.push('page') }) }).self
    shell['popupAppMenu']!.call(host, { x: 1, y: 1, field: true })
    expect(focused).toEqual([])
    shell['popupAppMenu']!.call(host, { x: 1, y: 1 })
    expect(focused).toEqual(['page'])
  })

  // Windows and Linux draw it: under the button or the title, three submenus deep (MENUS.md § 3), and says when it goes.
  it('is drawn by Lucium at the point asked, with every level of its submenus, and says when it closes', () => {
    platform.popups.length = 0
    const level = (label: string, submenu: unknown[]) => ({ label, submenu: { items: submenu } })
    platform.menu = { popup: () => void platform.popups.push('system'), items: [level('Affichage', [level('Barre latérale', [level('Position', [{ label: 'À droite' }])])])] }
    const shown: Array<{ entries: Array<Record<string, any>>; at: unknown; closed?: () => void }> = []
    setDrawnMenus({ show: (_win: unknown, menu: (typeof shown)[number]) => (shown.push(menu), true) } as never)
    try {
      const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) }
      const ident = (b: unknown) => b
      const closed = (): void => {}
      expect(shell['popupAppMenu']!.call(fakeBrowser({ win, toCss: ident, fromCss: ident, activePage: () => undefined }).self, { x: 7, y: 34 }, closed)).toBe(true)
      expect(platform.popups).toEqual([])
      expect(shown[0]!.at).toEqual({ x: 7, y: 34 })
      expect(shown[0]!.entries[0]!.submenu[0].submenu[0].submenu[0].label).toBe('À droite')
      expect(shown[0]!.closed).toBe(closed)
    } finally {
      setDrawnMenus(null)
    }
  })

  // Without a view to draw it in, the system shows it: it says when it goes too, or the title of the drawn bar would stay marked.
  it('says when the menu of the system closes, where Lucium cannot draw it', () => {
    platform.popups.length = 0
    platform.menu = { popup: (options: unknown) => void platform.popups.push(options) }
    const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) }
    const ident = (b: unknown) => b
    const closed = (): void => {}
    shell['popupAppMenu']!.call(fakeBrowser({ win, toCss: ident, fromCss: ident, activePage: () => undefined }).self, { x: 7, y: 34 }, closed)
    expect(platform.popups).toEqual([{ window: win, x: 7, y: 34, callback: closed }])
  })

  // Escape on a menu opened from a title of the drawn bar: the keyboard goes back to the interface, where the title is, not to the page.
  it('gives the keyboard back to the interface when a menu opened from a title is left without a choice', () => {
    platform.menu = { popup: () => undefined, items: [{ label: 'Affichage', submenu: { items: [{ label: 'A', click: () => undefined }] } }] }
    const focused: string[] = []
    const shown: Array<{ dismissed: () => void }> = []
    setDrawnMenus({ show: (_win: unknown, menu: (typeof shown)[number]) => (shown.push(menu), true) } as never)
    try {
      const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }), webContents: { focus: () => focused.push('interface') } }
      const ident = (b: unknown) => b
      const host = fakeBrowser({ win, toCss: ident, fromCss: ident, activePage: () => ({ focus: () => focused.push('page') }) }).self
      platform.focused = { isDestroyed: () => false, focus: () => focused.push('page again') }
      expect(shell['popupAppMenu']!.call(host, { x: 1, y: 1, menu: 0, title: true })).toBe(true)
      shown[0]!.dismissed()
      expect(focused).toEqual(['page', 'interface'])
    } finally {
      platform.focused = null
      setDrawnMenus(null)
    }
  })

  it('opens nothing when the application has no menu installed', () => {
    const win = { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) }
    platform.menu = null
    const ident = (b: unknown) => b
    expect(shell['popupAppMenu']!.call(fakeBrowser({ win, toCss: ident, fromCss: ident }).self, { x: 1, y: 1 })).toBe(false)
  })
})

describe('the views on top of the pages', () => {
  /** A window's content view: `addChildView` puts the view on top, as Electron does with a view it already holds. */
  function contentView(...children: string[]) {
    const added: string[] = []
    const view = {
      children,
      addChildView: (child: string) => {
        view.children = [...view.children.filter((one) => one !== child), child]
        added.push(child)
      }
    }
    return { view, added }
  }
  const stack = (content: ReturnType<typeof contentView>, views: string[]) => shell['stackOnTop']!.call(fakeBrowser({ win: { contentView: content.view } }).self, views)

  it('are left alone when they already are on top, in their order', () => {
    const content = contentView('page', 'floating', 'overlay')
    stack(content, ['floating', 'overlay'])
    stack(content, ['overlay'])
    stack(content, [])
    expect(content.added).toEqual([])
  })

  it('go back on top, in their order, when a view came above them or the order is not theirs', () => {
    const above = contentView('floating', 'overlay', 'new page')
    stack(above, ['floating', 'overlay'])
    expect(above.view.children).toEqual(['new page', 'floating', 'overlay'])
    const swapped = contentView('page', 'overlay', 'floating')
    stack(swapped, ['floating', 'overlay'])
    expect(swapped.view.children).toEqual(['page', 'floating', 'overlay'])
    const missing = contentView('page')
    stack(missing, ['overlay'])
    expect(missing.view.children).toEqual(['page', 'overlay'])
  })
})
