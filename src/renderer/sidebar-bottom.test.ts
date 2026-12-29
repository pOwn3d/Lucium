// The foot of the sidebar and the bar in icons only (spec § 5.5 to § 5.7), and the media player's row (§ 18.4). The sheets are read for what they declare (a number
// that goes back fails here), the markup is the real sidebar's, drawn with no window. Written with the change, not run by it: the tests run once with the rest of the night.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage, t } from '@shared/i18n'
import { fr } from '@shared/i18n-fr'
import { MEDIA_PLAYER } from '@shared/media-player'
import { DOCK_WIDTH } from '@shared/frame-layout'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { tabName, type SidebarState } from '@shared/model'
import type { UiSnapshot } from '@shared/ipc'
import dockedCss from './docked-sidebar.css?raw'
import mediaPlayerCss from './media-player.css?raw'
import sidebarCss from './sidebar.css?raw'
import statesCss from './sidebar-states.css?raw'

vi.mock('./api', () => ({
  api: () => ({ spaceBackgroundMedia: async () => ({ ok: false }) }),
  useSnapshot: () => null
}))

import { Sidebar } from './Sidebar'
import { DockedSidebar } from './DockedSidebar'
import { MediaPlayer, MediaPlayerButton, MediaPlayers } from './MediaPlayer'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)
/** `count` spaces, the first one on screen (creating a space may bring it to the screen: the counter and the dots say which one is). */
const withSpaces = (count: number): SidebarState => {
  const first = createInitialState(ctx)
  const created = run(first, ...Array.from({ length: count - 1 }, (_, i): Action => ({ type: 'space/create', name: `Espace ${i + 2}`, emoji: '📚', hue: 20 + i * 30 })))
  return run(created, { type: 'space/select', id: first.spaces[0]!.id })
}

function snapshotOf(state: SidebarState, patch: Record<string, unknown> = {}): UiSnapshot {
  return { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', ...patch } as unknown as UiSnapshot
}
const spaceOf = (state: SidebarState) => state.spaces.find((space) => space.id === state.activeSpaceId)!
const footer = (state: SidebarState, patch: Record<string, unknown> = {}): string => /<footer[\s\S]*?<\/footer>/.exec(renderToStaticMarkup(createElement(Sidebar, { snapshot: snapshotOf(state, patch), space: spaceOf(state) })))?.[0] ?? ''

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, innerHeight: 800, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

/** The declarations of the rule written exactly with this selector, in one of the sheets. An `@import` at the head of a sheet ends at its semicolon: it is taken
 * out with the comments, or it would be read as the start of the first selector (« @import './palette.css'; .media-players »). */
const rule = (css: string, selector: string): string =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;{}]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => selectors!.trim() === selector)?.[2]?.trim() ?? ''

describe('the foot of the sidebar (§ 5.5)', () => {
  it('is two rows: the space and its dots above, the tools and « Nouvel espace » below, 86 px in all', () => {
    const body = rule(sidebarCss, '.sidebar .footer')
    expect(body).toContain('flex-direction: column')
    expect(body).toContain('height: 86px')
    expect(body).toContain('gap: 4px')
    expect(rule(sidebarCss, '.sidebar .footer-space')).toContain('height: 32px')
    expect(rule(sidebarCss, '.sidebar .footer-tools')).toContain('height: 30px')
    const markup = footer(createInitialState(ctx))
    expect(markup.indexOf('footer-space')).toBeGreaterThan(0)
    expect(markup.indexOf('footer-tools')).toBeGreaterThan(markup.indexOf('footer-space'))
  })

  it('has the name of the space as a button that opens the list of the spaces, named for a screen reader', () => {
    const state = createInitialState(ctx)
    const markup = footer(state)
    expect(markup).toMatch(/<button type="button" class="space-button" aria-haspopup="menu" aria-label="Espace [^"]+, afficher la liste des espaces">/)
    expect(markup).toContain(`<span class="space-button-name">${spaceOf(state).name}</span>`)
    const button = rule(sidebarCss, '.sidebar .space-button')
    expect(button).toContain('height: 32px')
    expect(button).toContain('border-radius: 8px')
    // No ground of its own: the tile alone wears the colour of the space.
    expect(button).not.toContain('background')
    expect(button).toContain('font-size: 13px')
    expect(button).toContain('font-weight: 600')
    const tile = rule(sidebarCss, '.sidebar .space-tile')
    expect(tile).toContain('width: var(--space-tile, 22px)')
    expect(tile).toContain('background: var(--espace-plein, var(--accent))')
    expect(tile).toContain('color: var(--sur-espace-plein, var(--sur-accent))')
  })

  it('writes the name of the space in full, cuts it with « … » past 220 px, and says it whole in the tooltip (§ 20.2)', () => {
    const name = rule(sidebarCss, '.sidebar .space-button-name')
    expect(name).toContain('max-width: 220px')
    expect(name).toContain('text-overflow: ellipsis')
    expect(name).toContain('white-space: nowrap')
    expect(name).toContain('overflow: hidden')
    // The chevron follows the name, the dots take the right edge.
    expect(rule(sidebarCss, '.sidebar .space-button > .lu-icon')).toContain('margin-left: -2px')
  })

  it('hides the header of the space above the tabs by default, and draws it only for a space that chose to show it (§ 20.2)', () => {
    const sidebar = (state: SidebarState): string => renderToStaticMarkup(createElement(Sidebar, { snapshot: snapshotOf(state), space: spaceOf(state) }))
    const base = createInitialState(ctx)
    expect(sidebar(base)).not.toContain('class="space-header')
    const shown = { ...base, spaces: base.spaces.map((sp) => ({ ...sp, hideHeader: false })) }
    expect(sidebar(shown)).toContain('class="space-header space-header-button"')
    // A profile that kept its old choice to hide it still hides it.
    expect(sidebar({ ...base, spaces: base.spaces.map((sp) => ({ ...sp, hideHeader: true })) })).not.toContain('class="space-header')
  })

  it('has a dot per space up to six, 16 x 28 around a dot of 10 px, the one on screen a capsule of 18 x 10', () => {
    const six = footer(withSpaces(6))
    expect(six.match(/class="space-dot /g)).toHaveLength(6)
    expect(six).not.toContain('space-counter')
    expect(six.match(/class="space-dot current/g)).toHaveLength(1)
    expect(six).toMatch(/aria-label="Aller à l’espace [^"]+"/)
    expect(rule(sidebarCss, '.sidebar .space-dot')).toMatch(/width: 16px; height: 28px/)
    expect(rule(sidebarCss, '.sidebar .space-dot-mark')).toMatch(/width: 10px; height: 10px/)
    expect(rule(sidebarCss, '.sidebar .space-dot.current .space-dot-mark')).toContain('width: 18px')
    expect(rule(sidebarCss, '.sidebar .space-dot.current .space-dot-mark')).toContain('var(--espace-plein, var(--accent))')
  })

  it('swaps the dots for the counter « 1 / 10 » beyond six spaces, which opens the same list', () => {
    const seven = footer(withSpaces(7))
    expect(seven).not.toContain('space-dot')
    expect(seven).toMatch(/<button type="button" class="space-counter" aria-haspopup="menu" aria-label="Espace 1 sur 7, afficher la liste">1 \/ 7<\/button>/)
    expect(footer(withSpaces(10))).toContain('>1 / 10</button>')
  })

  it('draws the gauge of the memory right after « Téléchargements » by default, and not once its setting is off', () => {
    const state = createInitialState(ctx)
    expect(state.settings.resourceGauge).toBe(true)
    const markup = footer(state)
    const at = ['footer-downloads', 'rg-ring', 'footer-new-space'].map((name) => markup.indexOf(name))
    expect(at[0]).toBeGreaterThan(0)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(footer({ ...state, settings: { ...state.settings, resourceGauge: false } })).not.toContain('rg-ring')
  })

  it('has « Bibliothèque » for the four places that keep what was seen, then the downloads, a free room, then « Créer » (the square in dotted lines)', () => {
    const markup = footer(createInitialState(ctx))
    const order = ['footer-library', 'footer-downloads', 'footer-new-space'].map((name) => markup.indexOf(name))
    expect(order.every((at) => at > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(markup).toContain('data-tip="Créer"')
    expect(markup).not.toMatch(/footer-archive|footer-history|footer-readlater/)
    // The dotted square is the icon of the family `space-new`; the + of a tab stays the row « Nouvel onglet ».
    expect(markup).toContain('stroke-dasharray')
    expect(rule(sidebarCss, '.sidebar .footer-tools .footer-tail')).toBe('margin-left: auto;')
    expect(rule(sidebarCss, '.sidebar .footer-side')).toContain('width: 30px; min-width: 24px; height: 30px')
  })

  it('puts one button before the downloads, and none in a private window: the downloads panel is placed from that count (downloads-popover.ts)', () => {
    const before = (markup: string): number => markup.slice(markup.indexOf('footer-tools'), markup.indexOf('footer-downloads')).match(/class="footer-side /g)?.length ?? 0
    // The button of the downloads itself is counted too: the cut is made inside its class.
    expect(before(footer(createInitialState(ctx)))).toBe(2)
    expect(before(footer(createInitialState(ctx), { private: true }))).toBe(1)
  })

  it('keeps no history, library, reading list or list of spaces in a private window, which has one space and keeps nothing', () => {
    const markup = footer(createInitialState(ctx), { private: true })
    expect(markup).toContain('footer-downloads')
    expect(markup).not.toMatch(/footer-library|space-dot|space-counter/)
    // No row of spaces either: the mention of the window stands among the tools.
    expect(markup).not.toContain('footer-space')
    expect(markup).toContain('<span class="footer-private footer-tail">Fenêtre privée</span>')
  })

  // A guest window is private underneath (shared/ipc.ts, `guest`): the private rules hold, the private look and words do not.
  it('names a guest window at its foot and says nothing of private browsing in it', () => {
    const initial = createInitialState(ctx)
    const state = { ...initial, spaces: [{ ...initial.spaces[0]!, name: t('guest-window.invite') }] }
    const markup = renderToStaticMarkup(createElement(Sidebar, { snapshot: snapshotOf(state, { private: true, guest: true }), space: state.spaces[0]! }))
    expect(markup).toContain('<span class="footer-private footer-tail">Invité</span>')
    expect(markup).not.toContain('private-note')
    expect(markup).not.toContain('Fenêtre privée')
    expect(markup).not.toContain('Navigation privée')
  })

  it('moves nothing when the bar is at the right: the sheet has no rule that mirrors the foot', () => {
    expect(sidebarCss).not.toMatch(/\.sidebar\.(?:at-)?right[^{]*\.footer/)
  })

  it('shrinks the tile of the space to 22 px in compact mode', () => {
    expect(rule(sidebarCss, '.sidebar.compact')).toBe('--ligne-barre: var(--ligne-barre-compacte);')
    expect(sidebarCss).toMatch(/\.sidebar\.compact \{ --space-tile: 22px; \}/)
  })
})

describe('the four states of the icon of the downloads (§ 5.6)', () => {
  it('has the colours of the end and of the failure, the segment in the colour of the space, and no ring', () => {
    expect(rule(statesCss, '.sidebar .dlc.done')).toBe('color: var(--succes);')
    expect(rule(statesCss, '.sidebar .dlc.fail')).toBe('color: var(--danger);')
    expect(rule(statesCss, '.sidebar .dlc-segment')).toBe('stroke: var(--espace-glyphe, var(--accent));')
    expect(statesCss).not.toMatch(/dlc-arc/)
  })

  it('stands the sliding segment still with less motion', () => {
    const reduced = [...statesCss.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((match) => match[1]!).join('\n')
    expect(reduced).toContain('.sidebar .dlc-segment.unknown { animation: none; }')
  })

  it('says the four states to a screen reader as the spec words them, in the three languages', () => {
    for (const key of ['downloads-progress', 'downloads-running', 'downloads-done', 'downloads-failed'] as const) {
      expect(fr[`sidebar.bottom.${key}`], key).toContain('Téléchargements')
    }
    expect(t('sidebar.bottom.downloads-progress', { n: 1, p: 62 })).toBe(frenchSpaces('Téléchargements : 1 en cours, 62 %'))
    setLanguage('en')
    expect(t('sidebar.bottom.downloads-progress', { n: 1, p: 62 })).toBe('Downloads: 1 in progress, 62%')
    expect(t('sidebar.bottom.downloads-failed')).toBe('Downloads: failed')
    setLanguage('es')
    expect(t('sidebar.bottom.downloads-done')).toBe('Descargas: terminada')
  })
})

describe('the bar in icons only (§ 5.7)', () => {
  const docked = (patch: Record<string, unknown> = {}): string => {
    const state = createInitialState(ctx)
    const snapshot = snapshotOf(state, patch)
    return renderToStaticMarkup(createElement(DockedSidebar, { snapshot, space: spaceOf(state), right: false }))
  }

  it('is 52 px wide', () => {
    expect(DOCK_WIDTH).toBe(52)
  })

  it('ends in a column: the tile of the space, then the tools stacked, « Créer », « Nouvel onglet » and « Déplier »', () => {
    const markup = docked()
    const order = [markup.indexOf('dock-space'), ...(['library', 'downloads', 'create'] as const).map((name) => markup.indexOf(`aria-label="${t(`sidebar.bottom.${name}`)}"`))]
    expect(order.every((at) => at > 0), JSON.stringify(order)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // The « + » of the list comes before the foot: the one of the tools is the last.
    expect(markup.lastIndexOf(t('sidebar.nouvel-onglet'))).toBeGreaterThan(order[3]!)
    expect(markup.indexOf(t('docked.deplier-la-barre'))).toBeGreaterThan(markup.lastIndexOf(t('sidebar.nouvel-onglet')))
    expect(markup.indexOf('rg-gauge')).toBeGreaterThan(order[2]!)
    expect(markup.indexOf('rg-gauge')).toBeLessThan(order[3]!)
    expect(rule(dockedCss, '.sidebar .dock-tool')).toContain('width: 30px; height: 30px')
  })

  it('has no library in a private window', () => {
    const markup = docked({ private: true })
    expect(markup).not.toContain(`aria-label="${t('sidebar.bottom.library')}"`)
    expect(markup).not.toContain('dock-space')
  })
})

describe('the media player (§ 18.4)', () => {
  const state = run(createInitialState(ctx), { type: 'tab/open', url: 'https://exemple.fr/musique', background: true })
  const tab = state.tabs.find((candidate) => candidate.url === 'https://exemple.fr/musique')!
  const info = { audible: true, playing: true, previous: true, next: false, video: false }
  const runtime = { tabs: { [tab.id]: info }, media: [tab.id], canGoBack: false, canGoForward: false } as never

  it('is a row of 40 px, 6 px above the foot, on the surface of the theme with corners of 10 px (a card, refonte A02)', () => {
    expect(rule(mediaPlayerCss, '.media-players')).toContain('margin: 0 8px 6px')
    expect(rule(mediaPlayerCss, '.media-player .mp-controls')).toContain('height: 40px')
    const clip = rule(mediaPlayerCss, '.media-player .mp-clip')
    expect(clip).toContain('background: var(--surface)')
    expect(clip).toContain('border-radius: 10px')
    expect(MEDIA_PLAYER.row).toBe(40)
  })

  it('has a thumbnail of 24 px with corners of 4, the title at 12 px semi-bold and the site at 12 px in the third text colour', () => {
    expect(rule(mediaPlayerCss, '.media-player .mp-thumb-box')).toMatch(/width: 24px; height: 24px; border-radius: 4px/)
    expect(rule(mediaPlayerCss, '.media-player .mp-title')).toMatch(/font-size: 12px; font-weight: 600/)
    expect(rule(mediaPlayerCss, '.media-player .mp-origin')).toMatch(/font-size: 12px/)
    expect(rule(mediaPlayerCss, '.media-player .mp-origin')).toContain('color: var(--text-3)')
  })

  it('draws the title and the site, then −10 s, play or pause, +10 s, the volume and the picture in picture, and keeps previous, next, the speed and the cross', () => {
    const markup = renderToStaticMarkup(createElement(MediaPlayer, { tab, info: info as never }))
    expect(markup).toMatch(/class="mp-origin">exemple\.fr</)
    for (const name of ['mp-site', 'mp-rewind', 'mp-toggle', 'mp-forward', 'mp-previous', 'mp-next', 'mp-rate', 'mp-pip', 'mp-volume-button', 'mp-close', 'mp-slider']) expect(markup, name).toContain(name)
    // The row comes first, then what unfolds under it.
    expect(markup.indexOf('mp-controls')).toBeLessThan(markup.indexOf('mp-commands'))
    expect(markup.indexOf('mp-commands')).toBeLessThan(markup.indexOf('mp-header'))
    expect(markup.indexOf('mp-header')).toBeLessThan(markup.indexOf('mp-volume-row'))
    expect(markup).toContain(`aria-label="${t('media-player.lecteur-title-site', { title: tabName(tab), site: 'exemple.fr' })}"`)
  })

  it('is folded away into a button of 26 px when a small window asks, and nothing is drawn in the column then', () => {
    expect(renderToStaticMarkup(createElement(MediaPlayers, { state, runtime, folded: true }))).toBe('')
    expect(renderToStaticMarkup(createElement(MediaPlayers, { state, runtime }))).toContain('data-media-player')
    const button = renderToStaticMarkup(createElement(MediaPlayerButton, { state, runtime }))
    expect(button).toContain('class="footer-side footer-player"')
    expect(button).toContain('aria-haspopup="dialog"')
    expect(button).toContain('data-playing="true"')
    expect(mediaPlayerCss).toMatch(/\.sidebar \.footer-player \{ color: var\(--espace-glyphe, var\(--sb-text\)\); \}/)
    expect(MEDIA_PLAYER.foldedButton).toBe(26)
    expect(MEDIA_PLAYER.popoverWidth).toBe(280)
  })

  it('draws nothing when no bar is open', () => {
    expect(renderToStaticMarkup(createElement(MediaPlayerButton, { state, runtime: { ...(runtime as object), media: [] } as never }))).toBe('')
  })
})
