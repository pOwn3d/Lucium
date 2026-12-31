// The sheet « Sites qui ne répondent plus » (DeadTabsSheet.tsx), drawn with no window on a snapshot (as tidy-panel.test.ts does): a row for each tab
// with its icon, its name, its address, its reason and its space, ticked at first; what « Fermer {n} onglets », « Plus tard » and a click on a row
// ask of the main process. Which tabs are offered: shared/dead-tabs.test.ts.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { DeadTabEntry } from '@shared/dead-tabs'
import { elementsOf, type Element } from './render.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as Array<[string, unknown[]]> }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => void holder.asked.push([name, args]) }), useSnapshot: () => holder.snapshot }))

import { DeadTabsSheet } from './DeadTabsSheet'
import { frenchSpaces } from '@shared/french-typography'
import { iconSource } from '@shared/site-icon'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
  holder.asked = []
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

/** Two spaces; three tabs in « Perso »: a test server gone, a site that refuses, and one with an icon of its own. */
function fixture(): { state: SidebarState; ids: string[] } {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'space/create', name: 'Perso', emoji: '🏡', hue: 100 }, ctx)
  const spaceId = state.spaces[1]!.id
  for (const url of ['https://staging.example/app', 'https://refuse.example/', 'https://icon.example/']) state = reduce(state, { type: 'tab/open', url, background: true, spaceId }, ctx)
  state = { ...state, tabs: state.tabs.map((tab, i) => ({ ...tab, title: ['Ancien test', 'Refus', 'Avec icône'][i]!, ...(i === 2 ? { faviconUrl: 'https://icon.example/favicon.ico' } : {}) })) }
  return { state, ids: state.tabs.map((tab) => tab.id) }
}

const ENTRIES = (ids: string[]): DeadTabEntry[] => [
  { id: ids[0]!, reason: 'not-found' },
  { id: ids[1]!, reason: 'refused' },
  { id: ids[2]!, reason: 'timed-out' }
]

function sheet(state: SidebarState, entries: DeadTabEntry[], off?: ReadonlySet<string>, extra: Record<string, unknown> = {}) {
  holder.snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, ...extra }
  const props = { entries, ...(off ? { initialOff: off } : {}) }
  const markup = renderToStaticMarkup(createElement(DeadTabsSheet, props))
  const elements = elementsOf(createElement(DeadTabsSheet, props))
  const text = (element: Element): string => {
    const children = element.props['children']
    return (Array.isArray(children) ? children : [children]).filter((child) => typeof child === 'string').join('')
  }
  const button = (label: string): Element => elements.find((element) => element.type === 'button' && (text(element) === label || element.props['aria-label'] === label))!
  const submit = (): void => (elements.find((element) => element.type === 'form')!.props['onSubmit'] as (event: { preventDefault(): void }) => void)({ preventDefault: () => undefined })
  const dispatched = (): Action[] => holder.asked.filter(([name]) => name === 'dispatch').map(([, args]) => args[0] as Action)
  const escape = (): void => (elements.find((element) => element.type === 'form')!.props['onKeyDown'] as (event: unknown) => void)({ nativeEvent: { key: 'Escape', defaultPrevented: false }, preventDefault: () => undefined, stopPropagation: () => undefined })
  return { markup, button, submit, escape, dispatched, asked: () => holder.asked.map(([name]) => name) }
}

describe('the sheet of the tabs whose site no longer answers', () => {
  it('speaks of one tab in the singular', () => {
    const { state, ids } = fixture()
    const help = (count: number) => /<p class="dt-help">([^<]*)</.exec(sheet(state, ENTRIES(ids).slice(0, count)).markup)?.[1]
    expect(help(1)).toBe(t('dead-tabs.aide-un'))
    expect(help(3)).toBe(t('dead-tabs.aide'))
  })

  it('is a dialog with a row for each tab: its icon, its name, its address, why, its space, and a tick box that is ticked', () => {
    const { state, ids } = fixture()
    const { markup } = sheet(state, ENTRIES(ids))
    expect(markup).toMatch(/role="dialog"[^>]*aria-modal="true"/)
    expect(markup).toContain('>3 onglets ne se sont pas chargés</h2>')
    for (const words of ['Ancien test', 'staging.example/app', 'Adresse introuvable', 'Refus', 'Connexion refusée', 'Délai dépassé', '🏡 Perso']) expect(markup, words).toContain(words)
    // The picture is the copy the main process keeps of the icon: the sheet asks the site for nothing.
    expect(markup).toContain(`src="${iconSource('https://icon.example/favicon.ico')}"`)
    expect(markup).not.toContain('src="https://')
    expect(markup.match(/<input class="dt-box" type="checkbox" (?!data-action)[^>]*\bchecked=""/g)).toHaveLength(3)
    expect(markup).toContain(frenchSpaces('aria-label="Fermer « Ancien test »"'))
    // Each row: the box, a click on the row that shows the tab, the reason as a tag, « Réessayer ». No « ⋯ » and no « Fermer » of its own.
    expect(markup).toContain(frenchSpaces('aria-label="Afficher l’onglet « Refus »"'))
    expect(markup).toContain(frenchSpaces('aria-label="Réessayer « Refus »"'))
    expect(markup).not.toContain('lu-more')
    expect(markup).not.toContain('>Afficher</button>')
    // « Fermer {n} onglets » is the main button, « Plus tard » beside it; « Tout réessayer » on the left.
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary"[^>]*>Fermer 3 onglets<\/button>/)
    expect(markup).toMatch(/>Plus tard<\/button>/)
    expect(markup).toMatch(/lu-foot-start[^>]*><button[^>]*>Tout réessayer<\/button><\/span>/)
    expect(markup).not.toContain('Tout garder')
    expect(markup).toContain('3 onglets cochés')
  })

  it('tells the reason of each row in words, as a tag', () => {
    const { state, ids } = fixture()
    const { markup } = sheet(state, ENTRIES(ids))
    expect(markup).toContain('<span class="lu-tag dt-why">Adresse introuvable</span>')
    expect(markup).toContain('<span class="lu-tag dt-why">Connexion refusée</span>')
  })

  it('makes the number of the main button follow the boxes', () => {
    const { state, ids } = fixture()
    expect(sheet(state, ENTRIES(ids), new Set([ids[0]!])).markup).toContain('>Fermer 2 onglets</button>')
    expect(sheet(state, ENTRIES(ids), new Set([ids[0]!, ids[1]!])).markup).toContain('>Fermer 1 onglet</button>')
  })

  it('does not name the space when the window has only one', () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://alone.example/', background: true }, ctx)
    const { markup } = sheet(state, [{ id: state.tabs[0]!.id, reason: 'reset' }])
    expect(markup).toContain('Connexion réinitialisée')
    expect(markup).not.toContain('dt-space')
  })

  it('closes the ticked tabs the usual way (to the archive, with « Annuler »), keeps the others, and goes', () => {
    const { state, ids } = fixture()
    const view = sheet(state, ENTRIES(ids), new Set([ids[1]!]))
    expect(view.markup).toContain('2 onglets cochés')
    view.submit()
    expect(view.dispatched()).toEqual([{ type: 'tabs/archive-many', ids: [ids[0], ids[2]] }, { type: 'tabs/keep-dead', ids: [ids[1]] }])
    expect(view.asked()).toContain('closeOverlay')
  })

  it('leaves with « Plus tard » without archiving nor keeping anything: nothing is remembered', () => {
    const { state, ids } = fixture()
    const view = sheet(state, ENTRIES(ids))
    ;(view.button('Plus tard').props['onClick'] as () => void)()
    expect(view.dispatched()).toEqual([])
    expect(view.asked()).toEqual(['closeOverlay'])
  })

  it('ticks and unticks every row with « Tout sélectionner »', () => {
    const { state, ids } = fixture()
    expect(sheet(state, ENTRIES(ids)).markup).toMatch(/<input class="dt-box" type="checkbox" data-action="all" checked=""\/>Tout sélectionner/)
    expect(sheet(state, ENTRIES(ids), new Set([ids[0]!])).markup).toMatch(/<input class="dt-box" type="checkbox" data-action="all"\/>Tout sélectionner/)
  })

  it('cannot close anything once every row is unticked', () => {
    const { state, ids } = fixture()
    const { markup } = sheet(state, ENTRIES(ids), new Set(ids))
    // Off, the button stays reachable (a tooltip can say why) and does nothing.
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary" aria-disabled="true" data-autofocus="true">Fermer 0 onglet<\/button>/)
    expect(markup).toContain('0 onglet coché')
  })

  it('shows a tab behind the sheet with « Afficher », and the sheet stays', () => {
    const { state, ids } = fixture()
    const view = sheet(state, ENTRIES(ids))
    ;(view.button(frenchSpaces('Afficher l’onglet « Ancien test »')).props['onClick'] as () => void)()
    expect(view.dispatched()).toEqual([{ type: 'tab/select', id: ids[0] }])
    expect(view.asked()).not.toContain('closeOverlay')
  })

  it('leaves out a tab closed since the notice, and the page of a favourite', () => {
    const { state, ids } = fixture()
    const changed = { ...state, tabs: state.tabs.filter((tab) => tab.id !== ids[0]).map((tab) => (tab.id === ids[1] ? { ...tab, favoriteId: 'fav' } : tab)) }
    const { markup } = sheet(changed, ENTRIES(ids))
    expect(markup).not.toContain('Ancien test')
    expect(markup).not.toContain('Refus<')
    expect(markup).toContain('Avec icône')
  })

  it('lists the pinned tabs first in one list, and counts them beside « Tout sélectionner »', () => {
    const { state, ids } = fixture()
    const pinned = { ...state, tabs: state.tabs.map((tab) => (tab.id === ids[2] ? { ...tab, pinned: true } : tab)) }
    const { markup } = sheet(pinned, ENTRIES(ids))
    expect(markup.indexOf('Avec icône')).toBeLessThan(markup.indexOf('Ancien test'))
    expect(markup).toContain('<span class="dt-counts">1 épinglé · 2 d’aujourd’hui</span>')
    expect(markup).not.toContain('<h3')
    // The pinned one is ticked as well: the button of the sheet asks first. Its box says that it leaves the pinned tabs.
    expect(markup.match(/<input class="dt-box" type="checkbox" (?!data-action)[^>]*\bchecked=""/g)).toHaveLength(3)
    expect(markup).toContain(frenchSpaces('aria-label="Retirer « Avec icône » des onglets épinglés"'))
    expect(markup).toContain(frenchSpaces('aria-label="Fermer « Ancien test »"'))
  })

  it('counts nothing when no pinned tab is among the rows', () => {
    const { state, ids } = fixture()
    expect(sheet(state, ENTRIES(ids)).markup).not.toContain('dt-counts')
  })

  it('sends the ticked tabs to the archive in one go, a pinned one with them, so that one « Annuler » brings them all back', () => {
    const { state, ids } = fixture()
    const pinned = { ...state, tabs: state.tabs.map((tab) => (tab.id === ids[2] ? { ...tab, pinned: true } : tab)) }
    const view = sheet(pinned, ENTRIES(ids), new Set([ids[1]!]))
    view.submit()
    expect(view.dispatched()).toEqual([{ type: 'tabs/archive-many', ids: [ids[2], ids[0]], pinned: true }, { type: 'tabs/keep-dead', ids: [ids[1]] }])
  })

  it('adds at the end the tabs a run finds while it is open, and says that the run goes on', () => {
    const { state, ids } = fixture()
    const { markup } = sheet(state, [ENTRIES(ids)[0]!], undefined, { deadTabs: [ENTRIES(ids)[0]!, ENTRIES(ids)[2]!], reloadRun: { done: 3, total: 9, phase: 'sleeping' } })
    expect(markup).toContain('>2 onglets ne se sont pas chargés</h2>')
    expect(markup.indexOf('Avec icône')).toBeGreaterThan(markup.indexOf('Ancien test'))
    expect(markup).not.toContain('Refus<')
    expect(markup).toContain(frenchSpaces('L’actualisation continue : la liste se complète au fil des résultats.'))
    expect(sheet(state, [ENTRIES(ids)[0]!]).markup).not.toContain('L’actualisation continue')
  })

  it('leaves with Escape without keeping anything: the next run offers them again (as « Plus tard »)', () => {
    const { state, ids } = fixture()
    const view = sheet(state, ENTRIES(ids))
    view.escape()
    expect(view.dispatched()).toEqual([])
    expect(view.asked()).toEqual(['closeOverlay'])
  })

  it('is written in the language of the interface', () => {
    setLanguage('en')
    const { state, ids } = fixture()
    const { markup } = sheet(state, ENTRIES(ids))
    for (const words of ['>3 tabs did not load</h2>', 'Address not found', '>Close 3 tabs</button>', '>Later</button>', '3 tabs checked']) expect(markup, words).toContain(words)
  })
})
