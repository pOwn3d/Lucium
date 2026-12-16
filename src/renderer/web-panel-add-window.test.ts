// « Ajouter la page au panneau » as the window wires it: offered for a page the panel does not have yet, greyed once it has it.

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

/** The add button of the web panel open beside a tab at `url`, the space keeping `kept`. */
function windowMarkup(url: string, kept: string[]): string {
  const base: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url, background: false }, ctx)
  const state: SidebarState = { ...base, spaces: base.spaces.map((space) => ({ ...space, webPanels: kept.map((address, k) => ({ id: `p${k}`, url: address, title: address })) })) }
  const runtime = { tabs: {}, canGoBack: false, canGoForward: false } as unknown as RuntimeState
  holder.snapshot = { state, runtime, platform: 'darwin', webPanel: { id: 'p0', title: 'Docs', url: 'https://docs.example/' }, lock: { appLocked: false, lockedSpaces: [], lockableSpaces: [] } }
  return renderToStaticMarkup(createElement(App))
}

function addButton(url: string, kept: string[]): string {
  const html = windowMarkup(url, kept)
  return /<button[^>]*class="side-panel-site add"[^>]*>/.exec(html)?.[0] ?? ''
}

describe('the add button of the web panel in the window', () => {
  it('is offered for a page the panel does not keep yet', () => {
    const button = addButton('https://news.example/', ['https://docs.example/'])
    expect(button).toContain('Ajouter la page en cours au panneau')
    expect(button).not.toContain('disabled')
  })

  it('is greyed once the panel keeps the page', () => {
    expect(addButton('https://docs.example/', ['https://docs.example/'])).toContain('disabled')
  })
})

describe('the second line of the web panel in the window (board B13)', () => {
  it('is drawn for the open panel, with the address it is at', () => {
    expect(windowMarkup('https://news.example/', [])).toContain('<span class="side-panel-address">docs.example</span>')
  })
})
