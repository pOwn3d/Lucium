// Apparence par espace, on the side of the main process: what a browser window gives to the surfaces it draws outside its interface (tooltip,
// bubble of a link, call mini window), on a stand-in of the class Browser (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import type { Appearance } from '@shared/theme'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const space = (id: string, appearance: Appearance) => ({ id, theme: { appearance } })

function schemeOf(window: { private?: boolean; guest?: boolean }, spaceId?: string): unknown {
  const state = { activeSpaceId: 'dark', spaces: [space('dark', 'dark'), space('light', 'light'), space('auto', 'auto')] }
  const fake = fakeBrowser({ store: { get: () => state }, isPrivate: () => window.private === true, isGuest: () => window.guest === true })
  return shell['forcedScheme']!.call(fake.self, ...(spaceId === undefined ? [] : [spaceId]))
}

describe('the appearance a window forces outside its interface', () => {
  it('is that of the active space, or of the space asked for', () => {
    expect(schemeOf({})).toBe('dark')
    expect(schemeOf({}, 'light')).toBe('light')
    expect(schemeOf({}, 'auto')).toBeUndefined()
    expect(schemeOf({}, 'gone')).toBeUndefined()
  })

  it('stays dark in a private window, and follows the space in a guest window', () => {
    expect(schemeOf({ private: true }, 'light')).toBe('dark')
    expect(schemeOf({ private: true, guest: true }, 'light')).toBe('light')
  })
})

describe('the surfaces that are given the appearance', () => {
  const forced = () => 'dark'

  it('the tooltip', () => {
    const show = vi.fn(async (..._args: unknown[]) => undefined)
    const fake = fakeBrowser({ k: () => 1, tooltipWindow: { show }, forcedScheme: forced })
    shell['showTooltip']!.call(fake.self, { text: 'x', x: 1, y: 1 })
    expect(show.mock.calls[0]![1]).toBe('dark')
  })

  it('the bubble of a hovered link', () => {
    const show = vi.fn(async (..._args: unknown[]) => undefined)
    const fake = fakeBrowser({
      visible: new Set(['tab']),
      fullscreenTab: null,
      pages: new Map([['tab', { shownBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) }]]),
      win: { getContentBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
      linkBubble: { show, hide: vi.fn() },
      forcedScheme: forced
    })
    shell['hoverLink']!.call(fake.self, 'tab', 'https://exemple.fr/')
    expect(show.mock.calls[0]![3]).toBe('dark')
  })

  it('the call mini window, for the space of the tab of the call', () => {
    const forcedScheme = vi.fn(() => 'light')
    const store = { get: () => ({ tabs: [{ id: 'tab', spaceId: 'work' }] }) }
    const fake = fakeBrowser({ store, ownerOf: () => undefined, forcedScheme })
    const owner = shell['callOwner']!.call(fake.self) as { schemeOf(tabId: string): unknown }
    expect(owner.schemeOf('tab')).toBe('light')
    expect(forcedScheme).toHaveBeenCalledWith('work')
  })

  it('the call mini window again, at every layout of the window (a theme changed during the call)', () => {
    const themeChanged = vi.fn()
    // The layout is stopped right after: what follows needs a real window.
    const stop = new Error('stop')
    const fake = fakeBrowser({
      win: { isDestroyed: () => false },
      store: { get: () => ({ settings: {} }) },
      leader: { callWindow: { themeChanged } },
      syncUiZoom: () => {
        throw stop
      }
    })
    expect(() => shell['layout']!.call(fake.self)).toThrow(stop)
    expect(themeChanged).toHaveBeenCalledTimes(1)
  })
})
