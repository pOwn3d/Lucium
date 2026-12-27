// The extras of the site panel: the actions of the web tools appear only while their function is on, and the
// footer leaves for the settings about sites. Rendered with the real component and a state with one open page (no window). What a button asks of the
// bridge is read the way site-permissions.test.ts reads it: the component is called as a function, and the handler it hands to a button is called.

import tileSheet from './site-panel.css?raw'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t as tr } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { sectionTitle } from '@shared/site-sections'

/** What the panel asked of the bridge, in order. */
const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as Array<{ call: string; request?: unknown }> }))
vi.mock('./api', () => ({
  api: () => ({
    openOverlay: (request: unknown) => holder.asked.push({ call: 'openOverlay', request }),
    closeOverlay: () => holder.asked.push({ call: 'closeOverlay' }),
    shareSite: () => holder.asked.push({ call: 'shareSite' }),
    annotatePage: () => holder.asked.push({ call: 'annotatePage' }),
    showMenu: (target: unknown) => holder.asked.push({ call: 'showMenu', target } as never),
    dispatch: (action: unknown) => holder.asked.push({ call: 'dispatch', request: action })
  }),
  useSnapshot: () => holder.snapshot
}))

import { SitePanel } from './SitePanel'
import { iconShapes } from './ui/Icon'
import { dropDowns } from './render.test-support'

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }

/** The panel's state: one open tab on `open.url` (a private tab with `open.private`), in a private window with `open.window`. */
function snapshotWith(settings: Partial<SidebarState['settings']>, open: { url?: string; private?: boolean; window?: boolean } = {}): void {
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: open.url ?? 'https://exemple.fr/a', spaceId: state.spaces[0]!.id, ...(open.private ? { private: true } : {}) }, ctx)
  state = reduce(state, { type: 'settings/update', patch: settings }, ctx)
  holder.snapshot = { state, extensions: [], runtime: { tabs: {} }, platform: 'darwin', annotateEnabled: true, private: open.window === true }
}

function page(settings: Partial<SidebarState['settings']> = {}, open: Parameters<typeof snapshotWith>[1] = {}): string {
  snapshotWith(settings, open)
  return renderToStaticMarkup(createElement(SitePanel))
}

/** Every element of a tree, depth first. */
function elementsOf(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elementsOf)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<Record<string, unknown>>
  return [element, ...elementsOf(element.props['children'] as ReactNode)]
}

/** The panel as the elements it returns (it keeps state, so it is called while a render is going on), and a click on the button that `find` picks. */
function click(settings: Partial<SidebarState['settings']>, find: (props: Record<string, unknown>) => boolean, open: Parameters<typeof snapshotWith>[1] = {}): void {
  snapshotWith(settings, open)
  let tree: ReactNode = null
  const Probe = () => {
    tree = SitePanel({})
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  const button = elementsOf(tree).find((element) => element.type === 'button' && find(element.props))
  expect(button, 'the button is in the panel').toBeDefined()
  holder.asked.length = 0
  ;(button!.props['onClick'] as () => void)()
}

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
  holder.asked.length = 0
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

const tileLabels = (markup: string): string[] => [...markup.matchAll(/<button class="scc-tile" aria-label="([^"]*)"/g)].map((m) => m[1]!)
const tileClick = (label: string, settings: Partial<SidebarState['settings']> = {}, open: Parameters<typeof snapshotWith>[1] = {}): void =>
  click({ notes: true, notesListButton: true, ...settings }, (props) => props['className'] === 'scc-tile' && props['aria-label'] === label, open)

// The tiles at the top of the panel are the actions of the menu « Plus d'actions » (src/shared/site-actions.ts), both at once (card 1793, decision of the project lead).
describe('the actions of the site panel', () => {
  it('hold every page action: search, capture, Retoucher, Partager, Annoter, notes and split view', () => {
    const labels = tileLabels(page({ notes: true, notesListButton: true }))
    for (const label of ['Rechercher dans la page', 'Capturer', 'Retoucher ce site', 'Partager', 'Annoter la page', 'Toutes les notes', 'Ajouter une vue scindée']) expect(labels, label).toContain(label)
  })

  it('draw them in the order of the menu « Plus d’actions », without its rules, and before the sections', () => {
    const markup = page({ notes: true, notesListButton: true, translateLocal: true, qrCode: true })
    expect(tileLabels(markup)).toEqual(['Rechercher dans la page', 'Traduire', 'Traduire du texte…', 'Traduire une zone…', 'Capturer', 'Annoter la page', 'Retoucher ce site', 'Partager', 'Toutes les notes', 'Ajouter une vue scindée', 'Code QR de cette page'])
    expect(markup.indexOf('class="scc-tiles"')).toBeGreaterThan(-1)
    expect(markup.indexOf('class="scc-tiles"')).toBeLessThan(markup.indexOf('class="scc-scroll"'))
  })

  it('add Traduire and the QR code each by its own switch, and the JSON formatter on the address of a JSON file only (as in the menu)', () => {
    const off = tileLabels(page({ translateLocal: false, jsonFormatter: true, qrCode: false }))
    for (const label of ['Traduire', 'Traduire du texte…', 'Traduire une zone…', 'Formateur JSON', 'Code QR de cette page']) expect(off, label).not.toContain(label)
    expect(tileLabels(page({ translateLocal: true, jsonFormatter: true, qrCode: true }))).toEqual(expect.arrayContaining(['Traduire', 'Code QR de cette page']))
    expect(tileLabels(page({ jsonFormatter: true }, { url: 'https://exemple.fr/data.json' }))).toContain('Formateur JSON')
    expect(tileLabels(page({ jsonFormatter: false }, { url: 'https://exemple.fr/data.json' }))).not.toContain('Formateur JSON')
  })

  it('leave the Tweak and the notes out of a private window', () => {
    const labels = tileLabels(page({ notes: true, notesListButton: true }, { window: true }))
    expect(labels).not.toContain('Retoucher ce site')
    expect(labels).not.toContain('Toutes les notes')
    expect(labels).toContain('Partager')
  })

  it('show a short word where the name takes two lines, the whole name being the accessible name and the tooltip; an icon hidden from screen readers', () => {
    const markup = page({ notes: true, notesListButton: true, translateLocal: true, qrCode: true })
    const tiles = [...markup.matchAll(/<button class="scc-tile"[^>]*>.*?<\/button>/g)].map((m) => m[0])
    expect(tiles.length).toBe(11)
    for (const tile of tiles) {
      const name = /aria-label="([^"]*)"/.exec(tile)![1]!
      const short = ({ 'Rechercher dans la page': 'Rechercher', 'Annoter la page': 'Annoter', 'Ajouter une vue scindée': 'Vue scindée' } as Record<string, string>)[name]
      expect(/\stitle="([^"]*)"/.exec(tile)?.[1], name).toBe(short ? name : undefined)
      expect(tile, name).toContain(`<span>${short ?? name}</span>`)
      expect(tile, name).toContain('aria-hidden="true"')
    }
  })

  it('ask what the toolbar buttons asked', () => {
    tileClick('Rechercher dans la page')
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'find' } }])
    tileClick('Traduire', { translateLocal: true })
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'translate' } }])
    // « Capturer › » opens its submenu (area, visible part, whole page), at the pointer: the panel is put away first.
    tileClick('Capturer')
    expect(holder.asked).toEqual([{ call: 'closeOverlay' }, { call: 'showMenu', target: { kind: 'toolbar', id: 'capture' } }])
    tileClick('Retoucher ce site')
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'boost', host: 'exemple.fr' } }])
    tileClick('Partager')
    expect(holder.asked).toEqual([{ call: 'closeOverlay' }, { call: 'shareSite' }])
    tileClick('Annoter la page')
    expect(holder.asked).toEqual([{ call: 'closeOverlay' }, { call: 'annotatePage' }])
    tileClick('Toutes les notes')
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'notes', scope: 'all' } }])
    tileClick('Ajouter une vue scindée')
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'commandbar', mode: 'split', initial: '' } }])
    tileClick('Code QR de cette page', { qrCode: true })
    expect(holder.asked).toEqual([{ call: 'openOverlay', request: { panel: 'qr', text: 'https://exemple.fr/a' } }])
  })

  it('leave no hole in the grid: a lone last tile takes the whole row', () => {
    const css = readFileSync(join(__dirname, 'site-panel.css'), 'utf8')
    expect(css).toMatch(/\.scc-tiles \.scc-tile:last-child:nth-child\(odd\)\s*\{\s*grid-column:\s*1 \/ -1/)
  })
})

describe('the height of the tiles', () => {
  const css = readFileSync(join(__dirname, 'site-panel.css'), 'utf8')
  const grid = (sheet: string): string => /body\.overlay \.scc-tiles \{([^}]*)\}/.exec(sheet)?.[1] ?? ''

  it('is the same on every row, and a tile is high enough for a two-line label', () => {
    expect(grid(css)).toMatch(/grid-auto-rows:\s*1fr/)
    expect(css).toMatch(/\.scc-tiles \.scc-tile \{[^}]*align-items:\s*center[^}]*min-height:\s*40px/)
  })

  it('measures what it says: a grid with rows of their own height is refused', () => {
    expect(grid(css.replace(/grid-auto-rows:\s*1fr;\s*/, ''))).not.toMatch(/grid-auto-rows:\s*1fr/)
  })
})

describe('the foot of the site panel', () => {
  it('holds the state of the connection only: no « Réglages du site… » link and no « Effacer ? » button (both exist elsewhere)', () => {
    const markup = page()
    expect(markup).toContain('class="scc-footer"')
    // The state of the connection is read first, before the actions of the panel.
    expect(markup.indexOf('class="scc-footer"')).toBeLessThan(markup.indexOf('class="scc-tiles"'))
    expect(markup).toContain('class="scc-secure')
    expect(markup).not.toContain('scc-site-settings')
    expect(markup).not.toContain('scc-more')
    // The settings and the erasing live in the sections above (permissions, « Cookies et données »), which stay.
    expect(markup).toContain(sectionTitle('data'))
  })
})

// The row opens the sheet « Effacer les données du site », whose title carries the bin: the row draws the same picture (card 2093). The broom is the cache's.
describe('the row that erases the data of a site', () => {
  it.each(['fr', 'en', 'es'] as const)('draws the bin, hidden from screen readers, and is named by its words (%s)', (language) => {
    setLanguage(language)
    snapshotWith({})
    let tree: ReactNode = null
    const Probe = () => {
      tree = SitePanel({})
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    // A folded section is not in the markup, its rows are in the tree all the same.
    const erase = elementsOf(tree).find((element) => element.type === 'button' && element.props['className'] === 'scc-setting' && renderToStaticMarkup(element).includes(`<strong>${tr('site-panel.effacer-les-donnees')}</strong>`))
    const row = renderToStaticMarkup(erase!)
    const paths = [...row.matchAll(/ d="([^"]*)"/g)].map((m) => m[1])
    expect(paths).toEqual(iconShapes('trash').map(({ props }) => props.d))
    expect(row).toContain('aria-hidden="true"')
    expect(row).not.toContain('aria-label')
  })
})

describe('the rows of the site panel that are on or off', () => {
  // « Effacer à la fermeture » was a switch and its neighbours plain buttons whose text said the state: a screen reader now hears a state on each.
  const textOf = (node: ReactNode): string => (Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : '')
  /** The role and the state of the row whose text starts with `name` (a folded section holds its rows all the same). */
  function rowOf(settings: Partial<SidebarState['settings']>, name: string): unknown[] {
    snapshotWith(settings)
    let tree: ReactNode = null
    const Probe = () => {
      tree = SitePanel({})
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    const row = elementsOf(tree).find((element) => element.type === 'button' && element.props['className'] === 'scc-setting' && textOf(element.props['children'] as ReactNode).startsWith(name))
    return [row?.props['role'], row?.props['aria-checked']]
  }

  it('says the developer mode and the automatic picture in picture as switches, with their state', () => {
    expect(rowOf({ autoPictureInPicture: false }, 'Mode développeur')).toEqual(['switch', false])
    expect(rowOf({ developerHosts: ['exemple.fr'] }, 'Mode développeur')).toEqual(['switch', true])
    expect(rowOf({ autoPictureInPicture: false }, 'Image dans l’image automatique')).toEqual(['switch', false])
    expect(rowOf({ autoPictureInPicture: true }, 'Image dans l’image automatique')).toEqual(['switch', true])
  })
})

describe('the "Contraste de la page" row of the site panel', () => {
  const url = 'https://www.exemple.fr/a'
  const readableButton = (props: Record<string, unknown>) => props['className'] === 'scc-setting' && String(props['title']).startsWith('Contraste de la page pour ce site')

  /** The panel's elements (the folded section holds its rows all the same), as `click` reads them. */
  function panelElements(settings: Partial<SidebarState['settings']>, open: Parameters<typeof snapshotWith>[1] = {}): ReactElement<Record<string, unknown>>[] {
    snapshotWith(settings, open)
    let tree: ReactNode = null
    const Probe = () => {
      tree = SitePanel({})
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    return elementsOf(tree)
  }
  const textOf = (node: ReactNode): string => (Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : '')
  /** What the row says (its title and its two lines), or null when the panel has no such row. */
  const rowOf = (settings: Partial<SidebarState['settings']>, open: Parameters<typeof snapshotWith>[1] = {}) => {
    const button = panelElements(settings, open).find((element) => element.type === 'button' && readableButton(element.props))
    return button ? textOf(button.props['children'] as ReactNode) : null
  }

  it('says what the site has: the default while it has nothing of its own, then its own mode', () => {
    expect(rowOf({})).toBe('Contraste de la pagePar défaut · Original')
    expect(rowOf({ readableMode: 'dark' })).toBe('Contraste de la pagePar défaut · Sombre')
    expect(rowOf({ readableMode: 'auto' })).toBe('Contraste de la pagePar défaut · Automatique')
    expect(rowOf({ readableMode: 'dark', siteReadableMode: { 'exemple.fr': 'light' } })).toBe('Contraste de la pageClair')
    expect(rowOf({ siteReadableMode: { 'exemple.fr': 'original' } })).toBe('Contraste de la pageOriginal')
    // The parent domain’s mode is the page’s own.
    expect(rowOf({ siteReadableMode: { 'exemple.fr': 'dark' } }, { url: 'https://blog.exemple.fr/' })).toBe('Contraste de la pageSombre')
  })

  it('goes through the choices one click at a time: the default, Sombre, Clair, Original, and back to the default', () => {
    const own = (mode: 'dark' | 'light' | 'original') => ({ siteReadableMode: { 'exemple.fr': mode } })
    const steps: Array<[Partial<SidebarState['settings']>, 'dark' | 'light' | 'original' | null]> = [[{}, 'dark'], [own('dark'), 'light'], [own('light'), 'original'], [own('original'), null]]
    for (const [settings, next] of steps) {
      click(settings, readableButton, { url })
      const [{ call, request }] = holder.asked as [{ call: string; request: { type: string; site: string; mode: unknown; tabId: string } }]
      expect(call).toBe('dispatch')
      expect(request, JSON.stringify(settings)).toMatchObject({ type: 'readable/site', site: url, mode: next })
      expect(typeof request.tabId).toBe('string')
      expect(request.tabId).not.toBe('')
    }
  })

  it('is there for a web page whatever the default, with no switch to turn on first', () => {
    expect(rowOf({ readableMode: 'original' })).not.toBeNull()
    expect(rowOf({ readableMode: 'dark' })).not.toBeNull()
  })

  it('counts among the display settings that are on, in the title of the section, when the site is not left as it is', () => {
    const shown = (settings: Partial<SidebarState['settings']>) => page(settings).match(/Affichage<\/span>(?:<span class="scc-section-sum ">([^<]*)<\/span>)?/)?.[1]
    const base = shown({ autoPictureInPicture: false })
    expect(shown({ autoPictureInPicture: false, readableMode: 'dark' })).not.toBe(base)
    expect(shown({ autoPictureInPicture: false, siteReadableMode: { 'exemple.fr': 'light' } })).not.toBe(base)
    expect(shown({ autoPictureInPicture: false, readableMode: 'dark', siteReadableMode: { 'exemple.fr': 'original' } })).toBe(base)
  })

  it('is not there for a page that is no web page, a private tab, or a private window: their sites are not written to the settings', () => {
    expect(rowOf({}, { url: 'about:blank' })).toBeNull()
    expect(rowOf({}, { url: 'file:///tmp/a.html' })).toBeNull()
    expect(rowOf({}, { private: true })).toBeNull()
    expect(rowOf({}, { window: true })).toBeNull()
  })
})

// « Un réglage pour chaque site » is gone (a setting of a setting): the panel always offers the autoplay of the site, and the choice of the site
// applies, even for a state file that kept the old switch off.
describe('the "Lecture automatique" row of the site panel', () => {
  const autoplayButton = (props: Record<string, unknown>) => props['className'] === 'scc-setting' && String(props['title']).startsWith('Lecture automatique pour ce site')
  const elements = (settings: Partial<SidebarState['settings']>, open: Parameters<typeof snapshotWith>[1] = {}): ReactElement<Record<string, unknown>>[] => {
    snapshotWith(settings, open)
    let tree: ReactNode = null
    const Probe = () => {
      tree = SitePanel({})
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    return elementsOf(tree)
  }
  const textOf = (node: ReactNode): string => (Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : '')
  const row = (settings: Partial<SidebarState['settings']>, open: Parameters<typeof snapshotWith>[1] = {}) => elements(settings, open).find((element) => element.type === 'button' && autoplayButton(element.props))

  it('is offered for a web page whatever an older state file kept, and says the choice of the site', () => {
    expect(row({ autoplayPerSite: true })).toBeDefined()
    const kept = row({ autoplayPerSite: false, siteAutoplay: { 'exemple.fr': 'allow' } })
    expect(kept).toBeDefined()
    expect(textOf(kept!.props['children'] as ReactNode)).toContain('Autoriser')
  })

  it('is not offered for a private tab, whose sites are not kept', () => {
    expect(row({}, { private: true })).toBeUndefined()
  })
})

describe('the "Son du site" row of the site panel', () => {
  const soundButton = (props: Record<string, unknown>) => props['className'] === 'scc-setting' && String(props['title']).startsWith('Le son de ce site')
  const row = (settings: Partial<SidebarState['settings']>, open: Parameters<typeof snapshotWith>[1] = {}) => {
    snapshotWith(settings, open)
    let tree: ReactNode = null
    const Probe = () => {
      tree = SitePanel({})
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    const button = elementsOf(tree).find((element) => element.type === 'button' && soundButton(element.props))
    return button ? button.props['aria-checked'] : null
  }

  it('is a switch that is off once the site is muted, its parent domain included', () => {
    expect(row({})).toBe(true)
    expect(row({ siteMuted: ['exemple.fr'] })).toBe(false)
    expect(row({ siteMuted: ['exemple.fr'] }, { url: 'https://blog.exemple.fr/' })).toBe(false)
  })

  it('mutes the site, then gives it its sound back', () => {
    for (const [siteMuted, muted] of [[[], true], [['exemple.fr'], false]] as const) {
      click({ siteMuted: [...siteMuted] }, soundButton, { url: 'https://www.exemple.fr/a' })
      expect(holder.asked).toMatchObject([{ call: 'dispatch', request: { type: 'mute/site', site: 'https://www.exemple.fr/a', muted } }])
    }
  })

  it('is not there for a private tab or a page with no site, and is there in a private window, over its own list', () => {
    expect(row({}, { private: true })).toBeNull()
    expect(row({}, { window: true })).toBe(true)
    expect(row({}, { url: 'file:///tmp/a.html' })).toBeNull()
  })
})

describe('the look of the panel (design of the refonte, T22)', () => {
  const css = readFileSync(join(__dirname, 'site-panel.css'), 'utf8')

  it('draws flat tiles with a quiet icon, and a chevron on the one that opens a submenu', () => {
    expect(css).toMatch(/\.scc-tiles \.scc-tile \{[^}]*box-shadow: none;[^}]*font-weight: var\(--w-regular\)/)
    const markup = page()
    expect([...markup.matchAll(/scc-tile-more/g)]).toHaveLength(1)
    expect(markup).toMatch(/aria-label="Capturer" aria-haspopup="menu"/)
  })

  it('says a state with a pill and its icon: the protection that is on, the page that is secure', () => {
    const markup = page()
    expect(markup).toMatch(/<span class="scc-section-sum ok"><span class="lu-sized"[^>]*><span class="lu-icon"/)
    expect(markup).toContain('class="scc-secure safe"')
  })
})

describe('the colour of the action tiles', () => {
  it('lays a little of the ink on the fill, so a tile is lighter than a dark card and darker than a light one', () => {
    for (const rule of ['.scc-tiles .scc-tile { background: color-mix(in srgb, var(--text) 6%, var(--scc-fill)); }', '.scc-tiles .scc-tile:hover { background: color-mix(in srgb, var(--text) 11%, var(--scc-fill)); }']) expect(tileSheet).toContain(rule)
  })
})

describe('the language asked of the site', () => {
  const row = (settings: Partial<SidebarState['settings']>) => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    // « Affichage » is folded by default.
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ display: true }), setItem: () => {} })
    const markup = page(settings)
    const list = dropDowns(markup).find((one) => one.options.some((option) => option.value === 'de'))!
    return { markup, options: list.options, chosen: list.options.find((option) => option.selected)!.label }
  }

  it('names the language of Lucium in the list, and says under the title that it is Lucium’s', () => {
    const { markup, chosen, options } = row({})
    expect(chosen).toBe('Français')
    expect(markup).toContain('>Celle de Lucium</span>')
    expect(options.map((option) => option.value)).not.toContain('fr')
  })

  it('says it was chosen for this site, and keeps a way back to the language of Lucium', () => {
    const { markup, chosen, options } = row({ siteLanguage: { 'exemple.fr': 'de' } })
    expect(chosen).toBe('Allemand')
    expect(markup).toContain('>Choisie pour ce site</span>')
    expect(options[0]).toMatchObject({ value: '', label: 'Français (Lucium)' })
  })

  it('names English where the generic locale is what the site is asked in', () => {
    expect(row({ reduceFingerprint: true, fingerprintStrict: true, fingerprintGenericLocale: true }).chosen).toBe('Anglais')
  })
})
