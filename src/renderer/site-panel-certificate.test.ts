// The « Certificat » button of the site panel (SitePanel.tsx): on the line of the connection, for an https page and for an http one (the sheet says it has
// none), not for a page of no server; it opens the certificate sheet and carries nothing (the main process reads the page on screen).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { elementsOf } from './render.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as Array<[string, unknown[]]> }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => void holder.asked.push([name, args]) }), useSnapshot: () => holder.snapshot }))

import { SitePanel } from './SitePanel'

function stateOn(url: string): SidebarState {
  const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
  const state = createInitialState(ctx)
  return reduce(state, { type: 'tab/open', url, spaceId: state.spaces[0]!.id }, ctx)
}

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
  holder.asked = []
})
afterEach(() => vi.unstubAllGlobals())

const panelOn = (url: string) => {
  holder.snapshot = { state: stateOn(url), runtime: { tabs: {}, canGoBack: false, canGoForward: false }, private: false, platform: 'darwin' }
  return { markup: renderToStaticMarkup(createElement(SitePanel, { closing: false })), elements: elementsOf(createElement(SitePanel, { closing: false })) }
}

describe('the « Certificat » button of the site panel', () => {
  it('is on the connection line of an https page and of an http one', () => {
    for (const url of ['https://exemple.fr/', 'http://exemple.fr/']) {
      const { markup } = panelOn(url)
      expect(markup, url).toMatch(/<button type="button" class="scc-cert">Certificat</)
    }
  })

  it('is not there for a page of no server', () => {
    for (const url of ['file:///Users/moi/page.html', 'about:blank']) expect(panelOn(url).markup, url).not.toContain('scc-cert')
  })

  it('opens the certificate sheet, and sends nothing with the request', () => {
    const { elements } = panelOn('https://exemple.fr/')
    const button = elements.find((element) => element.type === 'button' && element.props['className'] === 'scc-cert')!
    ;(button.props['onClick'] as () => void)()
    expect(holder.asked).toEqual([['openOverlay', [{ panel: 'certificate' }]]])
  })
})
