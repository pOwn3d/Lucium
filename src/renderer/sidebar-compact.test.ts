// Compact mode in the floating sidebar (spec § 5.7, § 6.3): the address goes up to the head of the sidebar, a field of 28 px under Précédent and Actualiser,
// with the mark of the connection and the favourite star; the tab on screen keeps its title. Drawn with the real sidebar, no window: the floating copy is
// the page loaded with `#float`, read when Sidebar.tsx is loaded.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { RuntimeState, SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import sidebarCss from './sidebar.css?raw'

vi.hoisted(() => {
  vi.stubGlobal('location', { hash: '#float' })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
})
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => null }))
const { Sidebar } = await import('./Sidebar')

const ADDRESS = 'https://exemple.fr/actualites/hiver'
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: false }

/** A window with one tab on `ADDRESS`, on screen, named « Les nouvelles », compact or not. */
function sidebar(settings: Partial<SidebarState['settings']>): string {
  const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: ADDRESS, spaceId: state.spaces[0]!.id }, ctx)
  state = reduce(state, { type: 'tab/update', id: state.tabs[0]!.id, patch: { title: 'Les nouvelles' } }, ctx)
  state = reduce(state, { type: 'settings/update', patch: settings }, ctx)
  const snapshot = { state, runtime, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
  return renderToStaticMarkup(createElement(Sidebar, { snapshot, space: state.spaces[0]! }))
}
const COMPACT = { compactMode: true, sidebarVisible: false, showToolbar: false }
const pill = (markup: string): string => /<button class="url-pill"[^>]*>([\s\S]*?)<\/button>/.exec(markup)?.[1]?.replace(/<[^>]+>/g, '') ?? ''
const title = (markup: string): string => /<span class="tab-title">([^<]*)<\/span>/.exec(markup)?.[1] ?? ''

beforeEach(() => setLanguage('fr'))
afterAll(() => vi.unstubAllGlobals())

describe('the address in compact mode', () => {
  it('is a field at the head of the floating sidebar, under Précédent and Actualiser, before the tabs', () => {
    const markup = sidebar(COMPACT)
    expect(markup).toMatch(/<aside class="sidebar floating compact /)
    const at = (needle: string): number => markup.indexOf(needle)
    expect(at('class="urlbar"')).toBeGreaterThan(-1)
    expect(at(`aria-label="${t('sidebar.precedent')}"`)).toBeGreaterThan(-1)
    expect(at(`aria-label="${t('sidebar.recharger')}"`)).toBeGreaterThan(-1)
    expect(at(`aria-label="${t('sidebar.precedent')}"`)).toBeLessThan(at('class="urlbar"'))
    expect(at(`aria-label="${t('sidebar.recharger')}"`)).toBeLessThan(at('class="urlbar"'))
    expect(at('class="urlbar"')).toBeLessThan(at('class="tab-title"'))
    expect(pill(markup)).toBe('exemple.fr')
  })

  it('leaves the tab on screen its title, and tells the connection beside the field', () => {
    const markup = sidebar(COMPACT)
    expect(title(markup)).toBe('Les nouvelles')
    expect(markup.match(/class="urlbar"/g)).toHaveLength(1)
    expect(markup).toMatch(new RegExp(`aria-label="${t('toolbar.infos-et-reglages-du-site')}"[^>]*>🔒</button>`))
  })

  it('shows the whole address when « Afficher l’adresse complète » is on, as the toolbar it stands for would', () => {
    expect(pill(sidebar({ ...COMPACT, fullUrlInToolbar: true }))).toBe('exemple.fr/actualites/hiver')
    // Not compact: the toolbar is there, and the sidebar has no field of its own.
    expect(sidebar({ compactMode: true, fullUrlInToolbar: true })).not.toContain('class="urlbar"')
  })

  it('is 28 px high (spec § 6.3)', () => {
    expect(sidebarCss).toContain('.sidebar.compact .url-pill { height: 28px; padding: 0 10px; border-radius: 8px; line-height: 28px; }')
  })
})
