// The four finishes of the sidebar chosen on the mock-ups (refonte 5/10): the folders (an open one is a tinted block, and every folder says how many links it holds),
// the pinned tab on screen (raised, not washed), the favourites (a quiet wash under the pointer, and no « ⋯ » button) and, in media-contrast.test.ts, the media player
// that follows the theme. The markup is the real sidebar's, drawn with no window; the sheet is read for what it declares.
// Where the mock-ups and docs/refonte/SPEC.md disagree the spec wins: the tinted block has the corners of the spec (10 px, § 5.1), not the 12 px of the mock-up.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import sidebarCss from './sidebar.css?raw'
import tokensCss from './tokens.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({ spaceBackgroundMedia: async () => ({ ok: false }) }), useSnapshot: () => holder.snapshot }))

import { Sidebar } from './Sidebar'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

function sidebar(state: SidebarState): string {
  const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin' } as unknown as UiSnapshot
  holder.snapshot = snapshot
  return renderToStaticMarkup(createElement(Sidebar, { snapshot, space: state.spaces.find((space) => space.id === state.activeSpaceId)! }))
}

/** The declarations of the rules whose selector list holds exactly `selector` (the commas inside `:has(…)` and `:not(…)` do not split). */
function ruleOf(css: string, selector: string): string {
  const found = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors!.split(/,(?![^()]*\))/).some((one) => one.trim() === selector))
  expect(found.length, `a rule for ${selector}`).toBeGreaterThan(0)
  return found.map(([, , body]) => body!).join(' ')
}
const valueOf = (rule: string, property: string): string | null => new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+?)\\s*(?:;|$)`).exec(rule)?.[1] ?? null

describe('the number of links of a folder, in the sidebar', () => {
  /** Folder « Parent » with two tabs and a folder « Enfant » with one: three links for the first, one for the second. Each folder opens or closes on its own. */
  function filed(collapsed: boolean, childCollapsed = collapsed): SidebarState {
    let s = createInitialState(ctx)
    s = run(s, { type: 'folder/create', name: 'Parent' })
    const parent = s.folders[0]!.id
    s = run(s, { type: 'folder/create', name: 'Enfant', parentId: parent })
    const child = s.folders.find((f) => f.name === 'Enfant')!.id
    for (const name of ['p1', 'p2', 'e1']) s = run(s, { type: 'tab/open', url: `https://${name}.example/`, background: true })
    const id = (name: string) => s.tabs.find((t) => t.url === `https://${name}.example/`)!.id
    s = run(s, { type: 'tab/move', id: id('p1'), toIndex: 99, pinned: true, folderId: parent }, { type: 'tab/move', id: id('p2'), toIndex: 99, pinned: true, folderId: parent }, { type: 'tab/move', id: id('e1'), toIndex: 99, pinned: true, folderId: child })
    return { ...s, folders: s.folders.map((f) => ({ ...f, collapsed: f.id === child ? childCollapsed : collapsed })) }
  }
  const words = (markup: string, name: string): string => new RegExp(`<span class="folder-name">${name}</span>[\\s\\S]*?<span class="folder-count-words">([^<]*)</span>`).exec(markup)?.[1] ?? ''

  it('is written on every folder row, open or closed, the links of the folders inside it counted too', () => {
    for (const collapsed of [false, true]) {
      expect(words(sidebar(filed(collapsed)), 'Parent'), `parent, collapsed ${collapsed}`).toBe('3 liens')
      // The row of the child is on screen only inside an open parent: a closed folder shows nothing of what it holds.
      expect(words(sidebar(filed(false, collapsed)), 'Enfant'), `child, collapsed ${collapsed}`).toBe('1 lien')
    }
    expect(sidebar(filed(true, false))).not.toContain('<span class="folder-name">Enfant</span>')
  })

  it('is in English too', () => {
    setLanguage('en')
    expect(words(sidebar(filed(false)), 'Parent')).toBe('3 links')
    expect(words(sidebar(filed(false)), 'Enfant')).toBe('1 link')
  })
})

describe('a pinned tab on screen', () => {
  /** A pinned tab and a Today tab; `on` is the one on screen. */
  function twoTabs(on: 'pinned' | 'today'): string {
    let s = createInitialState(ctx)
    for (const name of ['pin', 'today']) s = run(s, { type: 'tab/open', url: `https://${name}.example/`, background: true })
    const id = (name: string) => s.tabs.find((t) => t.url === `https://${name}.example/`)!.id
    s = run(s, { type: 'tab/pin', id: id('pin') }, { type: 'tab/select', id: id(on === 'pinned' ? 'pin' : 'today') })
    return sidebar(s)
  }
  const rowClass = (markup: string, host: string): string => new RegExp(`<div class="(tab [^"]*)"[^>]*>(?:(?!<div class="tab )[\\s\\S])*?aria-label="${host}`).exec(markup)?.[1] ?? ''

  it('is marked as pinned, so that the sheet can raise it; the tab of Today on screen is not', () => {
    expect(rowClass(twoTabs('pinned'), 'pin.example').split(' ')).toEqual(expect.arrayContaining(['pinned', 'active']))
    expect(rowClass(twoTabs('today'), 'today.example').split(' ')).toContain('active')
    expect(rowClass(twoTabs('today'), 'today.example').split(' ')).not.toContain('pinned')
    expect(rowClass(twoTabs('today'), 'pin.example').split(' ')).toContain('pinned')
    expect(rowClass(twoTabs('today'), 'pin.example').split(' ')).not.toContain('active')
  })
})

describe('the favourites', () => {
  it('are one button each, with the name for a screen reader and the bubble: no « ⋯ » button, the menu is the right click', () => {
    let s = createInitialState(ctx)
    s = run(s, { type: 'favorite/add', url: 'https://un.example/', title: 'Un', spaceId: s.activeSpaceId }, { type: 'favorite/add', url: 'https://deux.example/', title: 'Deux', spaceId: s.activeSpaceId })
    const favorites = /<div class="favorites[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(sidebar(s))?.[1] ?? ''
    expect(favorites.match(/<button\b/g)).toHaveLength(2)
    expect(favorites).toContain('aria-label="Un"')
    expect(favorites).toContain('<span class="favorite-name" aria-hidden="true">Deux</span>')
    expect(favorites).not.toContain('⋯')
  })
})

describe('the sheet of the sidebar', () => {
  it('paints no block around an open folder: its row and what it holds sit on the ground of the sidebar, as before the redesign (card 1729)', () => {
    expect(sidebarCss).not.toMatch(/\.sidebar \.folder:has\(> \.folder-title(\.open|:not\(\.open\))\)/)
    expect(sidebarCss).not.toMatch(/\.sidebar \.folder(?![-\w])[^{]*\{[^}]*(background|border-radius|padding)\s*:/)
    expect(sidebarCss).not.toMatch(/\.folder-title\.open \.folder-count/)
  })

  it('writes the number of links small, dimmed, with digits of one width, at the end of the row, then a chevron, and never a guide line', () => {
    const count = ruleOf(sidebarCss, '.sidebar .folder-count')
    expect(valueOf(count, 'font-size')).toBe('var(--t-aide)')
    expect(valueOf(count, 'color')).toBe('var(--sb-dim)')
    expect(valueOf(count, 'margin-left')).toBe('auto')
    expect(valueOf(count, 'font-variant-numeric')).toBe('tabular-nums')
    expect(valueOf(tokensCss, '--t-xs')).toBe('11px')
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-chevron'), 'transform')).toBe('rotate(-90deg)')
    expect(sidebarCss).not.toMatch(/folder-guide|\.folder-body::before/)
  })

  it('keeps its words for a screen reader out of sight, and the digit out of the reading', () => {
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-count-words'), 'clip')).toBe('rect(0 0 0 0)')
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-count-words'), 'position')).toBe('absolute')
  })

  it('puts what a folder holds 26 px deeper (no tinted block to line the icons up in)', () => {
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-body'), 'margin-left')).toBe('26px')
  })

  it('writes the title of the Today group in the ordinary case, 12 px semi-bold: no more spaced capitals (spec § 2 and § 5.1)', () => {
    const head = ruleOf(sidebarCss, '.sidebar .today-head')
    expect(valueOf(head, 'font-size')).toBe('var(--t-aide)')
    expect(valueOf(head, 'font-weight')).toBe('var(--g-fort)')
    expect(head).not.toMatch(/text-transform:\s*uppercase|letter-spacing:\s*0\.0/)
  })

  it('gives a folder row the ring of the token on the keyboard, inside the row, not the one of Chromium', () => {
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-title:focus-visible'), 'outline')).toBe('var(--focus-largeur) solid var(--focus)')
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .folder-title:focus-visible'), 'outline-offset')).toBe('-2px')
  })

  it('raises every tab on screen, pinned or not: the relief ground, a fine line around it, the small shadow, semi-bold', () => {
    const relief = ruleOf(sidebarCss, '.sidebar .tab.active:not(.private-tab)')
    expect(valueOf(relief, 'background')).toBe('var(--surface-relief)')
    expect(valueOf(relief, 'box-shadow')).toBe('inset 0 0 0 1px var(--ligne), var(--ombre-petite)')
    expect(valueOf(relief, 'font-weight')).toBe('var(--g-fort)')
    expect(sidebarCss).not.toContain('.sidebar .tab.pinned.active')
  })

  it('gives the relief ground the surface in light and #3A3A60 in dark', () => {
    for (const [scheme, expected] of [['light', '#ffffff'], ['dark', '#3a3a60']] as const) {
      const values = tokenValues(tokensCss, { scheme, hue: 250 })
      expect(colorOf(values, 'var(--surface-relief)', scheme)).toEqual(colorOf(values, expected, scheme))
    }
  })

  it('writes a raised tab in the inks of its ground, which read at 4.5:1 on it in both appearances (the roles of the space are measured on the space)', () => {
    const relief = ruleOf(sidebarCss, '.sidebar .tab.active:not(.private-tab)')
    expect([valueOf(relief, '--sb-text'), valueOf(relief, '--sb-dim'), valueOf(relief, '--sb-glyph')]).toEqual(['var(--texte)', 'var(--texte-2)', 'var(--texte-2)'])
    for (const scheme of ['light', 'dark'] as const) {
      const values = tokenValues(tokensCss, { scheme, hue: 250 })
      const ground = colorOf(values, 'var(--surface-relief)', scheme)
      for (const ink of ['var(--texte)', 'var(--texte-2)']) expect(contrastRatio(colorOf(values, ink, scheme), ground), `${ink} ${scheme}`).toBeGreaterThanOrEqual(AA_TEXT)
    }
  })

  it('lights a favourite under the pointer with the wash of a row, not the one on screen, and draws no button on it', () => {
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .favorite:not(.active):hover'), 'background')).toBeNull()
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .favorite.active'), 'background')).toBe('var(--row-active)')
    expect(sidebarCss.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.favorite[^{]*\b(?:more|menu-button|favorite-menu)\b/)
    // The bubble with the name and the ring of the keyboard are the ones that were there.
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .favorite:hover .favorite-name'), 'opacity')).toBe('1')
    expect(valueOf(ruleOf(sidebarCss, '.sidebar .favorite:focus-visible'), 'outline')).toBe('var(--focus-largeur) solid var(--focus)')
  })
})
