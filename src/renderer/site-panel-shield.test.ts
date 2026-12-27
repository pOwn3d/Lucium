// @vitest-environment happy-dom
// The panel of the site hangs from the shield at the start of the address, like the bubbles of permission: the card, its arrow and the point it grows from.
// The geometry is measured in pixels, the shell and the layer are the real ones over stand-ins (no window is opened). It used to open at the right end of the
// window, where the button stood before the shield moved into the address.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SITE_POPOVER_MOTION } from '@shared/command-bar'
import { popoverRightInset, sitePopoverAtShield, SITE_POPOVER_WIDTH } from '@shared/frame-layout'
import { Channel, type LuciumApi, type OverlayRequest, type UiSnapshot } from '@shared/ipc'
import type { TabItem } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { methodsOf, overlayHost } from '../main/shell/browser-fake.test-support'
import { OverlayHost } from './OverlayHost'
import { reportShield, tellShield } from './shield-place'
import { Toolbar } from './Toolbar'
import { installBridge, mount, settle, type Mounted } from './dom.test-support'
import css from './site-panel.css?raw'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('../main/shell/browser')
const shell = methodsOf(Browser.prototype)

/** Where the middle of the arrow and the two ends of the card are, in the window. */
function drawn(shield: number, windowWidth: number, rightInset = 13): { left: number; right: number; tip: number } {
  const { left, arrow } = sitePopoverAtShield({ shield, windowWidth, rightInset })
  return { left, right: left + Math.min(SITE_POPOVER_WIDTH, windowWidth - 26), tip: left + arrow }
}

describe('where the panel of the site goes', () => {
  it.each([
    ['sidebar at the left', 390, 1440, 13],
    ['sidebar at the right', 130, 1440, popoverRightInset({ sidebarRight: true, sidebarVisible: true, sidebarWidth: 323 })],
    ['narrow window', 390, 700, 13],
    ['narrowest card', 200, 360, 13]
  ])('points its arrow at the shield, inside the window: %s', (_name, shield, windowWidth, rightInset) => {
    const box = drawn(shield, windowWidth, rightInset)
    expect(box.tip).toBe(shield)
    expect(box.left).toBeGreaterThanOrEqual(13)
    expect(box.right).toBeLessThanOrEqual(windowWidth - 13)
  })

  it('starts 34 px before the shield when there is room, as the bubbles of permission do', () => {
    expect(sitePopoverAtShield({ shield: 390, windowWidth: 1440, rightInset: 13 })).toEqual({ left: 356, arrow: 34 })
  })

  it('stops at the right edge of the page card, the arrow going on to the shield', () => {
    expect(sitePopoverAtShield({ shield: 900, windowWidth: 1200, rightInset: 326 })).toEqual({ left: 454, arrow: 393 })
  })

  it('keeps its arrow off the rounded corners', () => {
    expect(sitePopoverAtShield({ shield: 20, windowWidth: 1440, rightInset: 13 }).arrow).toBe(27)
    expect(sitePopoverAtShield({ shield: 1439, windowWidth: 1440, rightInset: 13 }).arrow).toBe(SITE_POPOVER_WIDTH - 27)
  })

  it('is as wide as its stylesheet says, and places the card and the arrow from the variables', () => {
    expect(css).toContain(`width: ${SITE_POPOVER_WIDTH}px;`)
    expect(css).toMatch(/\.backdrop\.popover\.popover-shield:not\(\.popover-left\)\s*\{\s*justify-content: flex-start; padding: 51px 0 0 var\(--scc-left\)/)
    expect(css).toMatch(/\.popover-shield \.scc\s*\{\s*transform-origin: var\(--scc-arrow-x\) -9px/)
    expect(css).toMatch(/\.popover-shield \.scc \.scc-arrow\s*\{\s*right: auto; left: calc\(var\(--scc-arrow-x\) - 15px\)/)
  })
})

describe('what the shell tells the panel of the site', () => {
  function shellWith(shieldAt: number | null, own: { showToolbar?: boolean; split?: boolean; shown?: OverlayRequest } = {}) {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    let state = createInitialState(ctx)
    for (const url of ['https://a.example/', 'https://b.example/']) state = reduce(state, { type: 'tab/open', url, spaceId: state.spaces[0]!.id }, ctx)
    const [first, second] = state.tabs.slice(-2).map((tab) => tab.id) as [string, string]
    if (own.split) state = reduce(state, { type: 'split/create', tabId: first, withTabId: second, focus: 'second' }, ctx)
    state = { ...state, settings: { ...state.settings, showToolbar: own.showToolbar !== false } }
    const fake = overlayHost({}, {
      shieldAt,
      shieldShown: shell['shieldShown'],
      atShield: shell['atShield'],
      openOverlay: shell['openOverlay'],
      withPaneAnchor: shell['withPaneAnchor'],
      tooltipWindow: { hide: () => undefined },
      setShieldAt: shell['setShieldAt'],
      shieldUnderToolbar: shell['shieldUnderToolbar'],
      store: { get: () => state },
      overlayRequest: own.shown ?? null,
      k: () => 1.25
    })
    return fake
  }
  const asked = (fake: ReturnType<typeof shellWith>, request: OverlayRequest = { panel: 'site' }) => shell['atShield']!.call(fake.self, request)
  const sent = (fake: ReturnType<typeof shellWith>) => fake.calls.filter((call) => call.name === 'overlay.webContents.send' && call.args[0] === Channel.showOverlay).map((call) => call.args[1])

  it('gives the middle of the shield in the pixels of the interface, whatever the interface size', () => {
    expect(asked(shellWith(390))).toEqual({ panel: 'site', shield: 390 })
  })

  it('gives none with the toolbar hidden, in a split view or before a shield is told, whatever the request carries', () => {
    const forged = { panel: 'site', shield: 7, moved: true } as const
    expect(asked(shellWith(390, { showToolbar: false }), forged)).toEqual({ panel: 'site' })
    expect(asked(shellWith(390, { split: true }), forged)).toEqual({ panel: 'site' })
    expect(asked(shellWith(null), forged)).toEqual({ panel: 'site' })
  })

  it('sends it with the request of the panel when it opens', () => {
    const fake = shellWith(390)
    shell['openOverlay']!.call(fake.self, { panel: 'site' })
    expect(sent(fake)).toEqual([{ panel: 'site', shield: 390 }])
  })

  it('leaves the panel of a pane to its strip', () => {
    const anchor = { x: 0, y: 0, width: 600, height: 32 }
    expect(asked(shellWith(390), { panel: 'site', anchor })).toEqual({ panel: 'site', anchor })
  })

  it('tells the open panel when its shield moves, and says nothing to a panel of a pane', () => {
    const open = shellWith(390, { shown: { panel: 'site', shield: 390 } })
    shell['setShieldAt']!.call(open.self, 280)
    expect(sent(open)).toEqual([{ panel: 'site', shield: 280, moved: true }])

    const pane = shellWith(390, { shown: { panel: 'site', anchor: { x: 0, y: 0, width: 600, height: 32 } } })
    shell['setShieldAt']!.call(pane.self, 280)
    expect(sent(pane)).toEqual([])
  })
})

describe('the layer that draws the panel of the site', () => {
  let mounted: Mounted | null = null
  let show: (request: OverlayRequest | null) => void = () => undefined

  function layer(settings: Record<string, unknown> = {}, closeOverlay: () => void = () => undefined): HTMLElement {
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const snapshot = { state: { ...state, settings: { ...state.settings, ...settings } } } as unknown as UiSnapshot
    installBridge({
      getSnapshot: async () => snapshot,
      closeOverlay,
      onShowOverlay: (listener: (request: OverlayRequest | null) => void) => {
        show = listener
        return () => undefined
      }
    } as Partial<LuciumApi>)
    mounted = mount(createElement(OverlayHost))
    return mounted.container
  }
  const backdrop = (container: HTMLElement) => container.querySelector<HTMLElement>('.backdrop')!
  const resize = (width: number) => act(async () => {
    window.innerWidth = width
    window.dispatchEvent(new Event('resize'))
  })

  afterEach(() => {
    mounted?.unmount()
    mounted = null
    window.innerWidth = 1024
  })

  it.each([['left', false], ['right', true]])('hangs the card from the shield, sidebar at the %s', async (_side, sidebarRight) => {
    window.innerWidth = 1440
    const container = layer({ sidebarRight })
    await settle(() => show({ panel: 'site', shield: 390 }))
    expect(backdrop(container).classList.contains('popover-shield')).toBe(true)
    expect(backdrop(container).style.getPropertyValue('--scc-left')).toBe('356px')
    expect(backdrop(container).style.getPropertyValue('--scc-arrow-x')).toBe('34px')
  })

  it('follows a narrowed window, even when the shield stays where it was', async () => {
    window.innerWidth = 1440
    const container = layer()
    await settle(() => show({ panel: 'site', shield: 390 }))
    await resize(600)
    expect(backdrop(container).style.getPropertyValue('--scc-left')).toBe('167px')
    expect(backdrop(container).style.getPropertyValue('--scc-arrow-x')).toBe('223px')
  })

  it('moves with its shield without being drawn again', async () => {
    window.innerWidth = 1440
    const container = layer()
    await settle(() => show({ panel: 'site', shield: 390 }))
    const card = container.querySelector('.scc')
    expect(card).not.toBeNull()
    await settle(() => show({ panel: 'site', shield: 280, moved: true }))
    expect(backdrop(container).style.getPropertyValue('--scc-left')).toBe('246px')
    expect(container.querySelector('.scc')).toBe(card)
  })

  it('still closes when its shield moves while it folds back', async () => {
    const close = vi.fn()
    layer({}, close)
    await settle(() => show({ panel: 'site', shield: 390 }))
    await settle(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    await settle(() => show({ panel: 'site', shield: 280, moved: true }))
    await settle(() => new Promise((done) => setTimeout(done, SITE_POPOVER_MOTION.closeMs + 80)))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('keeps its place at the right end without a shield', async () => {
    const container = layer()
    await settle(() => show({ panel: 'site' }))
    expect(backdrop(container).className).not.toContain('popover-shield')
    expect(backdrop(container).getAttribute('style')).toBeNull()
  })
})

describe('where the toolbar says its shield is', () => {
  it('is said again when the bar is drawn again, as when the chip of a private page pushes the shield', async () => {
    let left = 100
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left, width: 24 }) as DOMRect)
    const told: Array<number | null> = []
    installBridge({ setShieldAt: (x: number | null) => void told.push(x) } as Partial<LuciumApi>)
    const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'A', pinned: false, createdAt: 1, lastActiveAt: 2 }
    const props = (current: TabItem) => ({ space: { profileId: 'default' } as never, current, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, sidebarVisible: true, fullUrl: false, draggable: false })
    const bar = mount(createElement(Toolbar, props(tab)))
    expect(told.at(-1)).toBe(112)
    left = 180
    bar.rerender(createElement(Toolbar, props({ ...tab, private: true })))
    expect(told.at(-1)).toBe(192)
    bar.unmount()
    vi.restoreAllMocks()
  })

  it('says it again after a redraw that moved it, nothing for a shield that is not drawn, and nothing once it is gone', () => {
    const told: Array<number | null> = []
    installBridge({ setShieldAt: (x: number | null) => void told.push(x) } as Partial<LuciumApi>)
    let box = { left: 100, width: 24 }
    const shield = { getBoundingClientRect: () => box, closest: () => null } as unknown as HTMLElement
    vi.stubGlobal('ResizeObserver', undefined)
    const forget = reportShield(shield)!
    box = { left: 180, width: 24 }
    tellShield()
    // A very narrow bar hides the button (display: none): its box is empty.
    box = { left: 0, width: 0 }
    tellShield()
    forget()
    tellShield()
    expect(told).toEqual([112, 192, null, null])
    vi.unstubAllGlobals()
  })
})
