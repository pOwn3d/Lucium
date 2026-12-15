// The pinned extension icons of the toolbar (design handoff § 6.1 and § 14): after the rule, before « Extensions », and an extension with no icon is a
// 22 px tile of --accent-doux, not the grey letter of the library. The bar is drawn for real; the shadow root is a stand-in that records what it is given.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { ACTION_TILE_CSS, dressActionTiles } from './extension-action-tile'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))

import { App } from './App'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }), innerWidth: 1200 })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

const tab = (id: string, spaceId: string): TabItem => ({ id, spaceId, url: `https://${id}.example/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })

function windowMarkup(): string {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId
  const state = { ...base, tabs: [tab('a', spaceId)], activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: 'a' } }
  holder.snapshot = { state, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin' }
  return renderToStaticMarkup(createElement(App))
}

describe('the pinned extension icons of the toolbar', () => {
  it('stand after the rule and the buttons of the site, just before « Extensions » and « Plus d’actions »', () => {
    const markup = windowMarkup()
    const at = (needle: string): number => markup.indexOf(needle)
    for (const needle of ['class="tb-rule"', 'class="tb-actions"', 'aria-label="Extensions"', 'aria-label="Plus d’actions"', 'aria-label="Infos et protection du site"', 'aria-label="Ajouter une vue scindée"']) expect(at(needle), needle).toBeGreaterThan(-1)
    expect(at('aria-label="Infos et protection du site"')).toBeLessThan(at('class="tb-rule"'))
    expect(at('aria-label="Ajouter une vue scindée"')).toBeLessThan(at('class="tb-rule"'))
    expect(at('class="tb-rule"')).toBeLessThan(at('class="tb-actions"'))
    expect(at('class="tb-actions"')).toBeLessThan(at('aria-label="Extensions"'))
    expect(at('aria-label="Extensions"')).toBeLessThan(at('aria-label="Plus d’actions"'))
  })
})

describe('the tile of an extension with no icon', () => {
  it('is 22 px, on --accent-doux, with no colour written', () => {
    expect(ACTION_TILE_CSS).toMatch(/\.action\.no-icon::after\s*\{/)
    expect(ACTION_TILE_CSS).toMatch(/width:\s*22px;/)
    expect(ACTION_TILE_CSS).toMatch(/height:\s*22px;/)
    expect(ACTION_TILE_CSS).toMatch(/background-color:\s*var\(--accent-doux\);/)
    expect(ACTION_TILE_CSS).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  /** A shadow root that keeps the styles it is given. */
  function shadowRoot() {
    const styles: Array<{ attributes: Map<string, string>; textContent: string }> = []
    const root = {
      ownerDocument: { createElement: () => ({ attributes: new Map<string, string>(), textContent: '', setAttribute(this: { attributes: Map<string, string> }, name: string, value: string) { this.attributes.set(name, value) } }) },
      querySelector: (selector: string) => styles.find((style) => [...style.attributes.keys()].some((name) => selector.includes(`[${name}]`))) ?? null,
      appendChild: (style: (typeof styles)[number]) => styles.push(style)
    }
    return { root: root as unknown as ShadowRoot, styles }
  }

  it('is put in the shadow root of the list once, however often the list is drawn', () => {
    const { root, styles } = shadowRoot()
    dressActionTiles(root)
    dressActionTiles(root)
    expect(styles).toHaveLength(1)
    expect(styles[0]!.textContent).toBe(ACTION_TILE_CSS)
  })

  it('is nothing where the list has no shadow root (a private window defines no such element)', () => {
    expect(() => dressActionTiles(null)).not.toThrow()
    expect(() => dressActionTiles(undefined)).not.toThrow()
  })
})
