// Where the window draws the strip of a local site, drawn for real: under the page of a tab on its own, and not where the page is split,
// floating or on a site that is not local.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { RuntimeState, SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./Toolbar', () => ({ Toolbar: () => null }))

import { App } from './App'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
// The strip is off by default: these tests are about a window where the person kept it.
const at = (url: string): SidebarState => {
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url, background: false }, ctx)
  return { ...state, settings: { ...state.settings, localSiteStrip: true } }
}
const shown = (state: SidebarState): string => state.activeTabBySpace[state.activeSpaceId]!

const strips = (state: SidebarState, tabRuntime: Record<string, unknown> = {}, lockedSpaces: string[] = []): number => {
  const runtime = { tabs: { [shown(state)]: tabRuntime }, canGoBack: false, canGoForward: false } as unknown as RuntimeState
  holder.snapshot = { state, runtime, platform: 'darwin', lock: { appLocked: false, lockedSpaces, lockableSpaces: [] } }
  return renderToStaticMarkup(createElement(App)).split('class="local-strip lu"').length - 1
}

describe('the strip of a local site in the window', () => {
  const local = at('http://localhost:3000/')

  it('is under the page of a local site, and nowhere on another one', () => {
    expect(strips(local)).toBe(1)
    expect(strips(at('https://example.com/'))).toBe(0)
  })

  it('is not drawn when it is switched off', () => {
    expect(strips({ ...local, settings: { ...local.settings, localSiteStrip: false } })).toBe(0)
  })

  it('is not drawn where the page is elsewhere or hidden: split view, floating video, call window, locked space', () => {
    const two = reduce(local, { type: 'tab/open', url: 'http://localhost:4000/', background: false }, ctx)
    expect(strips(reduce(two, { type: 'split/create', tabId: shown(local), withTabId: shown(two) }, ctx))).toBe(0)
    expect(strips(local, { floating: true })).toBe(0)
    expect(strips(local, { callOut: { onTop: false } })).toBe(0)
    expect(strips(local, {}, [local.activeSpaceId])).toBe(0)
  })
})

describe('the bar of the mobile preview in the window', () => {
  const bars = (tabRuntime: Record<string, unknown>): number => {
    const state = at('https://example.com/')
    holder.snapshot = { state, runtime: { tabs: { [shown(state)]: tabRuntime }, canGoBack: false, canGoForward: false }, platform: 'darwin', lock: { appLocked: false, lockedSpaces: [], lockableSpaces: [] } }
    return renderToStaticMarkup(createElement(App)).split('class="phone-bar"').length - 1
  }

  it('is above the page of a tab in preview, and only there', () => {
    expect(bars({ phonePreview: { zoom: 1 } })).toBe(1)
    expect(bars({})).toBe(0)
  })
})
