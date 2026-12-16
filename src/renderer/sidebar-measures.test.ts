// The measures of the sidebar (spec § 5.1 to § 5.4): the lines of the list, the tiles of the favourites, the line between what is pinned and Today, the header of
// Today and its count, « Tout archiver » as an icon under 240 px, the order of the buttons of a row, the moon of a sleeping tab. The sheet is read for what it
// declares (a number that goes back to the old one fails here), the markup is the real sidebar's, drawn with no window.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage } from '@shared/i18n'
import { SIDEBAR_WIDTH_DEFAULT, SIDEBAR_WIDTH_MIN, type SidebarState, type TabItem } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { UiSnapshot } from '@shared/ipc'
import interactionsCss from './sidebar-interactions.css?raw'
import sidebarCss from './sidebar.css?raw'
import statesCss from './sidebar-states.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'

vi.mock('./api', () => ({
  api: () => ({ spaceBackgroundMedia: async () => ({ ok: false }) }),
  useSnapshot: () => null
}))

import { Sidebar } from './Sidebar'
import { SidebarUiContext, TabRow, type SidebarUi } from './SidebarRows'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)

function snapshotOf(state: SidebarState): UiSnapshot {
  return { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin' } as unknown as UiSnapshot
}
const sidebar = (state: SidebarState): string => renderToStaticMarkup(createElement(Sidebar, { snapshot: snapshotOf(state), space: state.spaces.find((space) => space.id === state.activeSpaceId)! }))
const open = (...urls: string[]): Action[] => urls.map((url): Action => ({ type: 'tab/open', url, background: true }))
const head = (markup: string): string => /<div class="today-head">([\s\S]*?)<\/div>/.exec(markup)?.[1] ?? ''

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

/** The declarations of the rule written exactly with this selector, in one of the sheets. */
const rule = (css: string, selector: string): string => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => selectors!.trim() === selector)?.[2]?.trim() ?? ''

describe('the lines of the list', () => {
  it('are 32 px high (28 in compact mode), 2 px apart, with corners of 8 px, a padding of 0 4px 0 8px and a text of 13 px', () => {
    expect(uiTokensCss).toMatch(/--ligne-barre: 32px; --ligne-barre-compacte: 28px;/)
    expect(rule(sidebarCss, '.sidebar.compact')).toBe('--ligne-barre: var(--ligne-barre-compacte);')
    for (const selector of ['.sidebar .new-tab', '.sidebar .folder-title', '.sidebar .split-row']) {
      const body = rule(sidebarCss, selector)
      expect(body, selector).toContain('height: var(--ligne-barre)')
      expect(body, selector).toContain('margin: 1px 0')
      expect(body, selector).toContain('border-radius: var(--r-moyen)')
    }
    const row = rule(sidebarCss, '.sidebar .tab')
    for (const declaration of ['height: var(--ligne-barre)', 'margin: 1px 0', 'padding: 0 4px 0 8px', 'border-radius: var(--r-moyen)', 'font-size: var(--t-texte)', 'gap: 8px']) expect(row, declaration).toContain(declaration)
    expect(uiTokensCss).toMatch(/--r-moyen: 8px/)
    expect(uiTokensCss).toMatch(/--t-texte: 13px/)
    for (const selector of ['.sidebar .new-tab', '.sidebar .folder-title']) expect(rule(sidebarCss, selector), selector).toContain('padding: 0 4px 0 8px')
  })

  it('carry an icon of 16 px, and the drop zones, the mark of a drop and the dragged tile follow the same measures', () => {
    expect(uiTokensCss).toMatch(/--icone: 16px/)
    expect(rule(sidebarCss, '.sidebar .tab-icon')).toContain('width: var(--icone); height: var(--icone)')
    expect(rule(sidebarCss, '.sidebar .favicon')).toContain('width: var(--icone); height: var(--icone)')
    expect(rule(sidebarCss, '.sidebar .folder-icon')).toContain('width: var(--icone); height: var(--icone)')
    expect(rule(sidebarCss, '.sidebar .new-tab .plus')).toContain('width: var(--icone); height: var(--icone)')
    expect(rule(interactionsCss, '.sidebar .pin-drop')).toContain('height: var(--ligne-barre)')
    expect(rule(interactionsCss, '.sidebar .folder-bottom-drop')).toContain('height: var(--ligne-barre)')
    expect(rule(interactionsCss, '.sidebar .drag-ghost.favorite')).toContain('height: 36px')
    // The 2 px line of a drop fills the 2 px between two rows; its box is 6 px for the dot (mock-up W09), centred on the gap.
    expect(rule(interactionsCss, '.sidebar .tab.drop-before::before, .sidebar .split-row.drop-before::before, .sidebar .folder-title.drop-before::before')).toBe('top: -4px;')
  })

  it('have buttons of 24 px at their right, whose cross is last (spec § 5.3)', () => {
    expect(uiTokensCss).toMatch(/--cible: 24px/)
    expect(rule(sidebarCss, '.sidebar .tab-button')).toContain('width: var(--cible); height: var(--cible)')
    expect(rule(sidebarCss, '.sidebar .tab-close')).toBe('margin: 0;')
    expect(rule(statesCss, ".sidebar .tab-sound[data-label]")).toContain('margin: 0')
    expect(rule(statesCss, ".sidebar .tab-sound[data-label]")).not.toMatch(/width|height/)
  })

  it('show the buttons that are not the state under the pointer, with the keyboard and on the row on screen, and keep the sound at rest', () => {
    expect(sidebarCss).toContain('.sidebar .tab:hover .hover-only, .sidebar .tab:focus-within .hover-only, .sidebar .tab.active .hover-only { display: inline-grid; }')
    expect(sidebarCss).toContain('.sidebar .tab.has-aux.active .hover-only { visibility: visible; }')
    // The sound is not `hover-only`: it is the state and the button.
    expect(rule(statesCss, '.sidebar .tab-sound')).toBe('color: var(--text-on-space);')
    expect(rule(statesCss, ".sidebar .tab-sound[aria-pressed='true']")).toBe('color: var(--sb-glyph); background: var(--tile);')
  })
})

describe('the favourites and the sidebar', () => {
  it('are tiles 36 px high, 6 px apart, four to a row, 10 px under the corner of the window and 8 px from the sides', () => {
    const grid = rule(sidebarCss, '.sidebar .favorites')
    expect(grid).toContain('grid-template-columns: repeat(4, 1fr)')
    expect(grid).toContain('gap: 6px')
    expect(grid).toContain('margin: 10px 8px 8px')
    expect(rule(sidebarCss, '.sidebar .favorite')).toContain('height: 36px')
    expect(rule(sidebarCss, '.sidebar .favorite')).toContain('border-radius: var(--r-moyen)')
    expect(rule(sidebarCss, '.sidebar .scroll')).toContain('padding: 0 8px')
  })

  it('are 280 px wide by default (200 at the least), and no stylesheet falls back on the old 323 px', () => {
    expect(SIDEBAR_WIDTH_DEFAULT).toBe(280)
    expect(SIDEBAR_WIDTH_MIN).toBe(200)
    expect(sidebarCss).not.toContain('323px')
    expect(sidebarCss).toContain('width: var(--sidebar-width, 280px)')
  })
})

describe('the line between what is pinned and Today', () => {
  it('is 1 px in the colour of the lines, with a margin of 10px 4px 6px', () => {
    const line = rule(sidebarCss, '.sidebar .section-divider')
    expect(line).toContain('margin: 10px 4px 6px')
    expect(line).toContain('border-top: 1px solid var(--sb-line)')
  })

  it('is drawn when something is pinned, and not otherwise', () => {
    const plain = run(createInitialState(ctx), ...open('https://a.example/', 'https://b.example/'))
    expect(sidebar(plain)).not.toContain('section-divider')
    const ids = plain.tabs.map((tab) => tab.id)
    expect(sidebar(run(plain, { type: 'tab/pin', id: ids[0]! }))).toContain('<div class="section-divider" role="separator"></div>')
  })
})

describe('the header of Today', () => {
  const folderOfTwo = (): SidebarState => {
    const base = run(createInitialState(ctx), ...open('https://a.example/', 'https://b.example/', 'https://c.example/', 'https://d.example/'))
    const ids = base.tabs.map((tab) => tab.id)
    return run(base, { type: 'folder/create-with', tabIds: [ids[0]!, ids[1]!], name: 'Dossier' })
  }

  it('is 28 px high, and reads « Aujourd’hui », then « {n} onglets »', () => {
    expect(rule(sidebarCss, '.sidebar .today-head')).toContain('height: 28px')
    const markup = head(sidebar(run(createInitialState(ctx), ...open('https://a.example/', 'https://b.example/'))))
    expect(markup).toContain('<span class="today-title">Aujourd’hui</span>')
    expect(markup).toContain('<span class="today-count"><span aria-hidden="true">2</span><span class="today-count-words">2 onglets</span></span>')
  })

  it('counts the tabs of the folders of Today and says how many in the bubble of the count: « dont 2 dans des dossiers »', () => {
    const filed = folderOfTwo()
    // A folder above the Today tabs is the pinned part: its tabs are not Today's.
    expect(head(sidebar(filed))).toContain('<span class="today-count"><span aria-hidden="true">2</span><span class="today-count-words">2 onglets</span></span>')
    const inToday = run(filed, { type: 'folder/bottom', id: filed.folders[0]!.id, bottom: true })
    expect(head(sidebar(inToday))).toContain('<span class="today-count" title="dont 2 dans des dossiers"><span aria-hidden="true">4</span><span class="today-count-words">4 onglets</span></span>')
  })

  it('agrees with its count: « 1 onglet », and a bubble of one in a folder says « un dossier »', () => {
    const base = run(createInitialState(ctx), ...open('https://a.example/'))
    expect(head(sidebar(base))).toContain('<span class="today-count-words">1 onglet</span>')
    const one = run(base, { type: 'folder/create-with', tabIds: [base.tabs[0]!.id], name: 'Seul' })
    const inToday = run(one, { type: 'folder/bottom', id: one.folders[0]!.id, bottom: true })
    expect(head(sidebar(inToday))).toContain('title="dont 1 dans un dossier"')
  })

  it('reads in English and in Spanish', () => {
    const two = run(createInitialState(ctx), ...open('https://a.example/', 'https://b.example/'))
    setLanguage('en')
    expect(head(sidebar(two))).toContain('<span class="today-title">Today</span><span class="today-count"><span aria-hidden="true">2</span><span class="today-count-words">2 tabs</span></span>')
    setLanguage('es')
    expect(head(sidebar(two))).toContain('<span class="today-title">Hoy</span><span class="today-count"><span aria-hidden="true">2</span><span class="today-count-words">2 pestañas</span></span>')
  })

  // The commands of the header are icons of 26 px (the mockups N01 of the sidebar redesign): their names are their bubbles.
  it('keeps the header on one line, its commands as named icons: « Tout archiver », then « Archives »', () => {
    const markup = head(sidebar(run(createInitialState(ctx), ...open('https://a.example/'))))
    expect(markup).toMatch(/<button class="today-all" title="Tout archiver · ⇧⌘K" aria-label="Tout archiver">/)
    expect(markup).toMatch(/<button class="today-archives" title="Archives · ⌥⌘A" aria-label="Archives">/)
    expect(markup.indexOf('today-all')).toBeLessThan(markup.indexOf('today-archives'))
    expect(rule(sidebarCss, '.sidebar .today-head')).toContain('white-space: nowrap')
    expect(rule(sidebarCss, '.sidebar .today-title')).toContain('text-overflow: ellipsis')
    expect(rule(sidebarCss, '.sidebar .today-actions')).toContain('flex: none')
    expect(rule(sidebarCss, '.sidebar .today-actions button')).toContain('width: 26px; height: 26px')
    expect(rule(sidebarCss, '.sidebar .today-count-words')).toContain('clip: rect(0 0 0 0)')
  })

  it('keeps « Tout archiver » and « Archives » in their place with no tab of Today, the first one greyed', () => {
    const markup = head(sidebar(createInitialState(ctx)))
    expect(markup).toMatch(/<button class="today-all"[^>]* disabled="">/)
    expect(markup).not.toMatch(/<button class="today-archives"[^>]* disabled/)
  })

  it('does not count the private tabs, which have their own section « Onglets privés · n » (spec § 19.10)', () => {
    const state = run(createInitialState(ctx), ...open('https://a.example/', 'https://b.example/'))
    const marked = { ...state, tabs: state.tabs.map((tab, i) => (i === 1 ? { ...tab, private: true } : tab)) }
    expect(head(sidebar(marked))).toContain('<span class="today-count-words">1 onglet</span>')
    expect(sidebar(marked)).toContain('Onglets privés · 1')
  })
})

describe('a row of the list', () => {
  const tab = { id: 't1', url: 'https://one.example/', title: 'One', spaceId: 's1', pinned: false, faviconUrl: undefined } as unknown as TabItem
  const ui: SidebarUi = {
    selected: new Set(),
    dragging: new Set(),
    mark: null,
    developerHosts: [],
    containers: [],
    badges: false,
    clickRow: () => undefined,
    menuRow: () => undefined,
    dragStartRow: () => undefined,
    dragStartFolder: () => undefined,
    dragEnd: () => undefined,
    clearSelection: () => undefined,
    hoverStart: () => undefined,
    hoverEnd: () => undefined
  }
  const row = (info: Record<string, unknown>, active = false, on: TabItem = tab): string =>
    renderToStaticMarkup(createElement(SidebarUiContext.Provider, { value: ui }, createElement(TabRow, { tab: on, active, inSplit: false, runtime: { tabs: { t1: info }, canGoBack: false, canGoForward: false } as never })))

  it('ends with the floating video, the sound and the cross, in that order, the sound alone showing at rest', () => {
    const markup = row({ awake: true, audible: true, muted: false, loading: false, floating: true })
    const floating = markup.indexOf('tab-floating')
    const sound = markup.indexOf('tab-sound')
    const close = markup.indexOf('tab-close')
    expect(floating).toBeGreaterThan(-1)
    expect(floating).toBeLessThan(sound)
    expect(sound).toBeLessThan(close)
    expect(markup).toMatch(/class="tab-button tab-floating hover-only"/)
    expect(markup).toMatch(/class="tab-button tab-sound"/)
    // The room of the floating video is kept at rest: nothing moves when the pointer arrives.
    expect(markup).toMatch(/class="tab [^"]*has-aux/)
  })

  it('puts the button of the pinned address before those three, not among them', () => {
    const pinned = { ...tab, pinned: true, anchorUrl: 'https://one.example/home' } as unknown as TabItem
    const markup = row({ awake: true, audible: true, muted: false, loading: false, floating: true }, false, pinned)
    expect(markup.indexOf('Revenir à l’adresse épinglée')).toBeGreaterThan(-1)
    expect(markup.indexOf('Revenir à l’adresse épinglée')).toBeLessThan(markup.indexOf('tab-floating'))
  })

  it('wears a moon and a bubble when it sleeps, and none when it is awake or on screen', () => {
    const asleep = row({ awake: false, loading: false })
    expect(asleep).toContain('<span class="tab-moon" aria-hidden="true">')
    expect(asleep).toContain(`title="${frenchSpaces('En veille : se recharge à l’ouverture')}"`)
    expect(asleep).toContain(`aria-description="${frenchSpaces('En veille : se recharge à l’ouverture')}"`)
    expect(asleep).toMatch(/class="tab asleep/)
    expect(row({ awake: true, loading: false })).not.toContain('tab-moon')
    expect(row({ awake: false, loading: false }, true)).not.toContain('tab-moon')
    // The name of the row is the title of the tab: the moon adds to its description, not to its name.
    expect(asleep).toContain('aria-label="One"')
  })
})
