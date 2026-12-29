// The docked sidebar (« barre collée ») as the window draws it, without a window: the real sidebar of a window that docked it is a column of tiles, the
// pinned tabs (the favourites when the space has none, never both, so no line between them); the site on screen is marked; the unread counts and dots are
// there; « Nouvel onglet » and « Déplier » at the foot. Every tile is a button with a name, and none of them (nor the column) opens the floating sidebar on
// a hover. The full sidebar has « Replier la barre », and a right click on either opens « Barre de cette fenêtre ».

import { readFileSync } from 'node:fs'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { RuntimeState, SidebarState, TabRuntime } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { WindowSidebar } from '@shared/window-sidebar'
import { elementsOf, type Element } from './render.test-support'

const holder = vi.hoisted(() => ({ calls: [] as Array<[string, unknown]> }))
vi.mock('./api', () => ({
  api: () =>
    new Proxy({} as Record<string, unknown>, {
      get: (_target, name: string) => (arg: unknown) => {
        holder.calls.push([name, arg])
        return name === 'dispatch' ? Promise.resolve() : undefined
      }
    }),
  useSnapshot: () => null
}))

import { Sidebar } from './Sidebar'
import { Icon } from './ui/Icon'
import { tileBubble, tileLabel } from './DockedSidebar'
import { TOOLTIP_TEXT_MAX } from '@shared/tooltip'
import { SidebarUiContext, type SidebarUi } from './SidebarRows'
import { frenchSpaces } from '@shared/french-typography'
import { iconShapes } from './ui/Icon'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)
const noop = (): void => undefined
const rowsUi: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
const underUi = (probe: ReactElement): ReactElement => createElement(SidebarUiContext.Provider, { value: rowsUi }, probe)

/** Two favourites (Mail, Agenda), two pinned tabs (Slack, WhatsApp) and a Today tab (Drive); Slack on screen. */
function fixture() {
  let state = run(createInitialState(ctx), { type: 'favorite/add', url: 'https://mail.example/', title: 'Mail' }, { type: 'favorite/add', url: 'https://agenda.example/', title: 'Agenda' })
  for (const [url, title] of [['https://slack.example/', 'Slack'], ['https://whatsapp.example/', 'WhatsApp'], ['https://drive.example/', 'Drive']]) {
    state = run(state, { type: 'tab/open', url: url!, background: true })
    const tab = state.tabs.find((t) => t.url === url)!
    state = run(state, { type: 'tab/update', id: tab.id, patch: { title: title! } })
  }
  const id = (title: string) => state.tabs.find((t) => t.title === title)!.id
  state = run(state, { type: 'tab/pin', id: id('Slack') }, { type: 'tab/pin', id: id('WhatsApp') }, { type: 'tab/select', id: id('Slack') })
  return { state, id }
}

/** The same window with no pinned tab (Slack and WhatsApp are in Today): the favourites, Mail and Agenda, are the column. */
function bareFixture() {
  const { state, id } = fixture()
  return { state: run(state, { type: 'tab/unpin', id: id('Slack') }, { type: 'tab/unpin', id: id('WhatsApp') }), id }
}

const AWAKE: TabRuntime = { loading: false, audible: false, muted: false, awake: true }

function snapshotOf(state: SidebarState, windowSidebar?: WindowSidebar, runtime: RuntimeState['tabs'] = {}): UiSnapshot {
  return {
    state,
    runtime: { tabs: { ...Object.fromEntries(state.tabs.map((tab) => [tab.id, AWAKE])), ...runtime }, canGoBack: false, canGoForward: false },
    engine: {},
    extensions: [],
    downloads: [],
    find: null,
    peek: null,
    sidePanel: null,
    toast: null,
    platform: 'darwin',
    private: false,
    ...(windowSidebar ? { windowSidebar } : {})
  } as unknown as UiSnapshot
}
const sidebar = (snapshot: UiSnapshot) => createElement(Sidebar, { snapshot, space: snapshot.state.spaces.find((s) => s.id === snapshot.state.activeSpaceId)! })
const markupOf = (snapshot: UiSnapshot) => renderToStaticMarkup(underUi(sidebar(snapshot)))
const tiles = (markup: string) => [...markup.matchAll(/<button[^>]*class="dock-tile[^"]*"[^>]*>/g)].map((match) => match[0])
const attr = (tag: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1]
const elements = (snapshot: UiSnapshot): Element[] => elementsOf(sidebar(snapshot), undefined, underUi)

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
  holder.calls.length = 0
})
afterEach(() => vi.unstubAllGlobals())

describe('the column of a docked sidebar', () => {
  it('takes the place of the full sidebar: the pinned tabs, a line, the Today tabs, and no favourite tile', () => {
    const { state } = fixture()
    const markup = markupOf(snapshotOf(state, { docked: true }))
    expect(markup).toContain('class="sidebar docked-sidebar at-left"')
    expect(markup).not.toContain('class="favorite ')
    expect(tiles(markup).map((tag) => attr(tag, 'aria-label'))).toEqual(['Slack, onglet 1 sur 3', 'WhatsApp, onglet 2 sur 3', 'Drive, onglet 3 sur 3'])
    expect(tiles(markup).map((tag) => attr(tag, 'data-tile')!.split(':')[0])).toEqual(['tab', 'tab', 'tab'])
    expect(markup).not.toContain('Mail')
    expect(markup).not.toContain('Agenda')
    expect(markup.indexOf('role="separator"')).toBeGreaterThan(markup.indexOf('aria-label="WhatsApp, onglet 2 sur 3"'))
    expect(markup.indexOf('role="separator"')).toBeLessThan(markup.indexOf('aria-label="Drive, onglet 3 sur 3"'))
  })

  it('has at its head the button that hides the sidebar, the two reloads once their setting is on, and « Tout fermer », which empties Today', () => {
    const { state } = fixture()
    const on = run(state, { type: 'settings/update', patch: { showReloadAllButton: true } })
    const markup = markupOf(snapshotOf(on, { docked: true }))
    const at = ['Masquer la barre latérale', 'Actualiser les onglets de tous les espaces', 'Actualiser les onglets de cet espace seulement', 'Tout fermer', 'Slack, onglet 1 sur 3'].map((label) => markup.indexOf(`aria-label="${frenchSpaces(label)}"`))
    expect(at.every((index) => index > 0), JSON.stringify(at)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(markupOf(snapshotOf(state, { docked: true }))).not.toContain('sidebar-reload-all')
    const clear = elements(snapshotOf(state, { docked: true })).find((element) => element.props['aria-label'] === 'Tout fermer')!
    ;(clear.props['onClick'] as () => void)()
    expect(holder.calls).toEqual([['dispatch', { type: 'today/clear' }]])
  })

  it('reloads the tabs of this space, or of every space, on a click of its two buttons', () => {
    const on = run(fixture().state, { type: 'settings/update', patch: { showReloadAllButton: true } })
    const all = elements(snapshotOf(on, { docked: true }))
    const click = (label: string) => (all.find((element) => element.type === 'button' && element.props['aria-label'] === frenchSpaces(label))!.props['onClick'] as () => void)()
    click('Actualiser les onglets de cet espace seulement')
    expect(holder.calls).toEqual([['reloadSpaceTabs', undefined]])
    holder.calls.length = 0
    click('Actualiser les onglets de tous les espaces')
    expect(holder.calls).toEqual([['reloadAllTabs', true]])
  })

  it('shows the favourites before the Today tabs, when the space has no pinned tab: they are the column rather than nothing', () => {
    const { state } = bareFixture()
    const markup = markupOf(snapshotOf(state, { docked: true }))
    expect(tiles(markup).map((tag) => attr(tag, 'aria-label'))).toEqual(['Mail', 'Agenda', 'WhatsApp, onglet 1 sur 3', 'Slack, onglet 2 sur 3', 'Drive, onglet 3 sur 3'])
    expect(tiles(markup).map((tag) => attr(tag, 'data-tile')!.split(':')[0])).toEqual(['favorite', 'favorite', 'tab', 'tab', 'tab'])
    expect(markup).toContain('role="separator"')
  })

  it('marks the site on screen, for the eye (a class) and for a screen reader (aria-current)', () => {
    const { state } = fixture()
    const marked = tiles(markupOf(snapshotOf(state, { docked: true }))).map((tag) => [attr(tag, 'aria-label'), / active"|class="dock-tile active/.test(tag), attr(tag, 'aria-current') ?? null])
    expect(marked).toEqual([['Slack, onglet 1 sur 3', true, 'page'], ['WhatsApp, onglet 2 sur 3', false, null], ['Drive, onglet 3 sur 3', false, null]])
    // A favourite is a tile only without pinned tab: the one whose page is on screen is marked.
    const bare = bareFixture()
    const agenda = bare.state.favorites.find((f) => f.title === 'Agenda')!.id
    const opened = run(bare.state, { type: 'favorite/open', id: agenda, spaceId: bare.state.activeSpaceId })
    const favourites = tiles(markupOf(snapshotOf(opened, { docked: true }))).map((tag) => [attr(tag, 'aria-label'), / active"|class="dock-tile active/.test(tag), attr(tag, 'aria-current') ?? null])
    expect(favourites.slice(0, 2)).toEqual([['Mail', false, null], ['Agenda', true, 'page']])
  })

  it('shows the unread count of a page, and says it in the name of the tile', () => {
    const { state, id } = fixture()
    const markup = markupOf(snapshotOf(state, { docked: true }, { [id('WhatsApp')]: { loading: false, audible: false, muted: false, awake: true, unread: 12 } }))
    expect(markup).toContain('aria-label="WhatsApp · 12 non lus, onglet 2 sur 3"')
    expect(markup).toMatch(/<span class="dock-badge" aria-hidden="true">12<\/span>/)
    expect(tileLabel({ title: 'Mail', url: 'https://mail.example/', unread: 1, dot: false })).toBe('Mail · 1 non lu')
    expect(tileLabel({ title: 'Slack', url: 'https://slack.example/', dot: true })).toBe('Slack · du nouveau')
    expect(tileLabel({ title: '  ', url: 'https://slack.example/', dot: false })).toBe('https://slack.example/')
  })

  it('says the unread count of a favourite from the page it opened, in a space without pinned tab', () => {
    const { state } = bareFixture()
    const mail = state.favorites.find((f) => f.title === 'Mail')!.id
    const opened = run(state, { type: 'favorite/open', id: mail, spaceId: state.activeSpaceId })
    const page = opened.tabs.find((t) => t.favoriteId === mail)!.id
    const markup = markupOf(snapshotOf(opened, { docked: true }, { [page]: { loading: false, audible: false, muted: false, awake: true, unread: 3 } }))
    expect(markup).toContain('aria-label="Mail · 3 non lus"')
    expect(markup).toMatch(/<span class="dock-badge" aria-hidden="true">3<\/span>/)
  })

  it('shows the dot of an icon that changed (with the marks of the rows on)', () => {
    const { state, id } = fixture()
    const markup = markupOf(snapshotOf(state, { docked: true }, { [id('Slack')]: { loading: false, audible: false, muted: false, awake: true, changedIcon: true } }))
    expect(markup).toContain('<span class="dock-dot" aria-hidden="true"></span>')
    expect(markup).toContain('aria-label="Slack · du nouveau, onglet 1 sur 3"')
  })

  it('wears the marks of the rows on its tiles, asleep, frozen and failed, and says them in the name of the tile (mock-ups W04 and W14)', () => {
    const { state, id } = fixture()
    const badged = run(state, { type: 'settings/update', patch: { tabStateBadges: true } })
    const runtime: RuntimeState['tabs'] = { [id('WhatsApp')]: { ...AWAKE, awake: false }, [id('Drive')]: { ...AWAKE, awake: false, frozen: true, failed: true } }
    const markup = markupOf(snapshotOf(badged, { docked: true }, runtime))
    expect(tiles(markup).map((tag) => attr(tag, 'aria-label'))).toEqual(['Slack, onglet 1 sur 3', 'WhatsApp, En veille, onglet 2 sur 3', 'Drive, Gelé, Erreur, onglet 3 sur 3'])
    expect(tiles(markup).map((tag) => / asleep"/.test(tag))).toEqual([false, true, false])
    // The frozen tile is faded as its row is, the site on screen excepted.
    expect(tiles(markup).map((tag) => / frozen"/.test(tag))).toEqual([false, false, true])
    expect(readFileSync(new URL('./docked-sidebar.css', import.meta.url), 'utf8')).toContain('.docked-sidebar .dock-tile.frozen:not(.active) .tab-icon > :not(.tab-frozen) { opacity: 0.55; }')
    for (const mark of ['tab-moon', 'tab-frozen', 'tab-error-dot']) expect(markup.split(`class="${mark}"`), mark).toHaveLength(2)
    // The bubble of the tile says the states: the marks have no native one of their own on top of it.
    expect(markup).not.toMatch(/<span class="tab-(icon|frozen|error-dot)"[^>]*title=/)
    // With the marks of the rows off, a sleeping tab keeps its moon, as its row does; frozen and failed are not said.
    const off = run(state, { type: 'settings/update', patch: { tabStateBadges: false } })
    const plain = markupOf(snapshotOf(off, { docked: true }, runtime))
    expect(tiles(plain).map((tag) => attr(tag, 'aria-label'))).toEqual(['Slack, onglet 1 sur 3', 'WhatsApp, En veille, onglet 2 sur 3', 'Drive, En veille, onglet 3 sur 3'])
    expect(plain).not.toContain('class="tab-frozen"')
  })

  it('puts the domain in the bubble of a tile, after its name and states, and never cuts it (mock-up W01)', () => {
    expect(tileBubble({ title: 'Page d’essai', url: 'http://127.0.0.1:8799/index.html', dot: false })).toBe('Page d’essai · 127.0.0.1:8799')
    expect(tileBubble({ title: 'Carnet', url: 'https://www.exemple.fr/a', dot: false, asleep: true })).toBe('Carnet · En veille · exemple.fr')
    const long = tileBubble({ title: 'x'.repeat(TOOLTIP_TEXT_MAX), url: 'https://exemple.fr/', dot: false })
    expect(long).toHaveLength(TOOLTIP_TEXT_MAX)
    expect(long.endsWith('… · exemple.fr')).toBe(true)
    // A page without a title is named by its address already.
    expect(tileBubble({ title: ' ', url: 'https://exemple.fr/a', dot: false })).toBe('https://exemple.fr/a')
  })

  it('has « Nouvel onglet » and « Déplier » at its foot, named for the keyboard and a screen reader', () => {
    const { state } = fixture()
    const markup = markupOf(snapshotOf(state, { docked: true }))
    expect(markup).toContain('aria-label="Nouvel onglet"')
    expect(markup).toContain('aria-label="Déplier la barre"')
    expect(markup).toContain(frenchSpaces('aria-label="Barre repliée : sites de l’espace'))
  })

  it('stands at the right of a window that put its sidebar there', () => {
    const { state } = fixture()
    expect(markupOf(snapshotOf(state, { docked: true, side: 'right' }))).toContain('class="sidebar docked-sidebar at-right"')
    // By the setting too, for a window that chose nothing but the column.
    expect(markupOf(snapshotOf(run(state, { type: 'settings/update', patch: { sidebarRight: true } }), { docked: true }))).toContain('at-right')
  })

  it('is not drawn while the sidebar is hidden (the edge opens the full floating sidebar)', () => {
    const { state } = fixture()
    const markup = markupOf(snapshotOf(run(state, { type: 'settings/update', patch: { sidebarVisible: false } }), { docked: true }))
    expect(markup).not.toContain('docked-sidebar')
    expect(markup).toContain('hot-edge')
  })

  it('shows the favourite a click on its tile opens (a space without pinned tab)', () => {
    const { state } = bareFixture()
    const all = elements(snapshotOf(state, { docked: true }))
    const button = (label: string) => all.find((element) => element.type === 'button' && element.props['aria-label'] === label)!
    ;(button('Agenda').props['onClick'] as () => void)()
    const favorite = state.favorites.find((f) => f.title === 'Agenda')!.id
    expect(holder.calls).toEqual([['dispatch', { type: 'favorite/open', id: favorite, spaceId: state.activeSpaceId }]])
  })

  it('moves a favourite with ⌥↓ on its tile, in the column and in the full sidebar', () => {
    const { state } = bareFixture()
    const mail = state.favorites.find((f) => f.title === 'Mail')!.id
    for (const [docked, label] of [[true, 'aria-label'], [false, 'data-favorite']] as const) {
      holder.calls.length = 0
      const tile = elements(snapshotOf(state, docked ? { docked } : undefined)).find((element) => element.type === 'button' && element.props[label] === (docked ? 'Mail' : mail))!
      ;(tile.props['onKeyDown'] as (e: unknown) => void)({ key: 'ArrowDown', altKey: true, currentTarget: {}, preventDefault: noop })
      expect(holder.calls, label).toEqual([['dispatch', { type: 'favorite/move', id: mail, direction: 1 }]])
    }
  })

  it('shows a site on a click, asks the main process for the full sidebar back, and opens « Barre de cette fenêtre » on a right click', () => {
    const { state, id } = fixture()
    const all = elements(snapshotOf(state, { docked: true }))
    const button = (label: string) => all.find((element) => element.type === 'button' && element.props['aria-label'] === label)!
    ;(button('WhatsApp, onglet 2 sur 3').props['onClick'] as () => void)()
    ;(button('Déplier la barre').props['onClick'] as () => void)()
    expect(holder.calls).toEqual([
      ['dispatch', { type: 'tab/select', id: id('WhatsApp') }],
      ['windowSidebar', { op: 'dock', docked: false }]
    ])
    holder.calls.length = 0
    const column = all.find((element) => element.type === 'nav')!
    ;(column.props['onContextMenu'] as (e: unknown) => void)({ target: { closest: () => null }, preventDefault: noop })
    expect(holder.calls).toEqual([['showMenu', { kind: 'space', id: state.activeSpaceId, sidebar: true }]])
    // A right click on a button of the column (« Nouvel onglet », « Déplier ») is not one on the column: no menu of the space.
    holder.calls.length = 0
    ;(column.props['onContextMenu'] as (e: unknown) => void)({ target: { closest: () => ({}) }, preventDefault: noop })
    expect(holder.calls).toEqual([])
  })

  it('opens the menu of a favourite (a space without pinned tab) or a tab on a right click on its tile, hung from the tile', () => {
    const { state, id } = fixture()
    const bare = bareFixture().state
    const buttonIn = (snapshot: UiSnapshot) => (label: string) => elements(snapshot).find((element) => element.type === 'button' && element.props['aria-label'] === label)!
    const tile = { getBoundingClientRect: () => ({ x: 8, y: 50, width: 40, height: 40 }) }
    const event = { currentTarget: tile, preventDefault: noop, stopPropagation: noop }
    ;(buttonIn(snapshotOf(bare, { docked: true }))('Mail').props['onContextMenu'] as (e: unknown) => void)(event)
    ;(buttonIn(snapshotOf(state, { docked: true }))('Slack, onglet 1 sur 3').props['onContextMenu'] as (e: unknown) => void)(event)
    const mail = bare.favorites.find((f) => f.title === 'Mail')!.id
    const anchor = { x: 8, y: 50, width: 40, height: 40 }
    expect(holder.calls).toEqual([
      ['showMenu', { kind: 'favorite', id: mail, anchor }],
      ['showMenu', { kind: 'tab', id: id('Slack'), anchor }]
    ])
  })

  it('draws nothing at the edge of a docked window but the column: no strip, no resize handle, and the grip at the page-facing edge answers a double-click only', () => {
    const { state } = fixture()
    for (const side of [undefined, 'right'] as const) {
      const snapshot = snapshotOf(state, { docked: true, ...(side ? { side } : {}) })
      const markup = markupOf(snapshot)
      expect(markup).not.toContain('hot-edge')
      expect(markup).not.toContain('resize-handle')
      expect(markup.match(/class="dock-edge"/g)).toHaveLength(1)
      const grip = elements(snapshot).find((element) => element.props['className'] === 'dock-edge')!
      expect(Object.keys(grip.props).filter((name) => /^on(Mouse|Pointer|Drag|Touch)/.test(name) || name === 'onClick').sort()).toEqual([])
      ;(grip.props['onDoubleClick'] as () => void)()
      expect(holder.calls).toEqual([['windowSidebar', { op: 'dock', docked: false }]])
      holder.calls.length = 0
    }
    // The sheet gives the column no hover state for its edge, and no strip or handle of the full sidebar.
    const css = readFileSync(new URL('./docked-sidebar.css', import.meta.url), 'utf8')
    expect(css).not.toMatch(/\.dock-edge[^{]*:hover/)
    expect(css).not.toMatch(/hot-edge|resize-handle/)
  })

  it('is the column all the same with the compact mode on and the toolbar shown or not: nothing slides in from the edge, no strip is drawn', () => {
    const { state } = fixture()
    for (const showToolbar of [true, false]) {
      const compactOn = run(state, { type: 'settings/update', patch: { compactMode: true, showToolbar } })
      const markup = markupOf(snapshotOf(compactOn, { docked: true }))
      expect(markup).toContain('class="sidebar docked-sidebar at-left"')
      expect(markup).not.toContain('hot-edge')
      expect(tiles(markup).map((tag) => attr(tag, 'aria-label'))).toEqual(['Slack, onglet 1 sur 3', 'WhatsApp, onglet 2 sur 3', 'Drive, onglet 3 sur 3'])
    }
  })

  it('names the ring of the memory with what a press does, since it opens the task manager and no panel (mock-up W14)', () => {
    const { state } = fixture()
    const gauged = run(state, { type: 'settings/update', patch: { resourceGauge: true } })
    const ring = /<button[^>]*class="dock-tool rg-gauge[^>]*>/.exec(markupOf(snapshotOf(gauged, { docked: true })))![0]
    expect(attr(ring, 'aria-label')).toBe('Ressources du navigateur, ouvrir le gestionnaire de tâches')
  })

  it('opens no floating sidebar on a hover: no strip at its edge, and the pointer on a tile or a tool arms the bubble, never the edge', () => {
    vi.useFakeTimers()
    try {
      for (const { state } of [fixture(), bareFixture()]) {
        const snapshot = snapshotOf(state, { docked: true })
        expect(markupOf(snapshot)).not.toContain('hot-edge')
        holder.calls.length = 0
        const hover = { clientX: 20, clientY: 60 }
        for (const element of elements(snapshot)) {
          ;(element.props['onMouseEnter'] as ((e: unknown) => void) | undefined)?.(hover)
          ;(element.props['onMouseMove'] as ((e: unknown) => void) | undefined)?.(hover)
          vi.advanceTimersByTime(2000)
          ;(element.props['onMouseLeave'] as (() => void) | undefined)?.()
        }
        const names = holder.calls.map(([name]) => name)
        expect(names).not.toContain('hotEdge')
        // The bubbles still work: a tile or a tool says its name after the wait.
        expect(names).toContain('tooltip')
      }
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the full sidebar of a window', () => {
  it('has « Replier la barre » at its top, which docks the sidebar of this window', () => {
    const { state } = fixture()
    const fold = elements(snapshotOf(state)).find((element) => element.type === 'button' && element.props['aria-label'] === 'Replier la barre')
    expect(fold?.props['className']).toBe('icon sidebar-dock')
    ;(fold!.props['onClick'] as (e: unknown) => void)({ altKey: false })
    expect(holder.calls).toEqual([['windowSidebar', { op: 'dock', docked: true }]])
  })

  it('draws on it a chevron away from the page, the reverse of « Déplier », not the drawing of the button that hides the sidebar', () => {
    const { state } = fixture()
    const markup = markupOf(snapshotOf(state))
    const drawing = (name: string) => new RegExp(`aria-label="${name}"[^>]*>.*?<svg[^>]*>(.*?)</svg>`, 's').exec(markup)?.[1]
    expect(drawing('Replier la barre')).toBe(renderToStaticMarkup(createElement(Icon, { name: 'chevron-left' })).match(/<svg[^>]*>(.*?)<\/svg>/)![1])
    expect(drawing('Replier la barre')).not.toBe(drawing('Masquer la barre latérale'))
    // At the right of the window, the page is on the other side: the chevron is mirrored.
    expect(readFileSync(new URL('./docked-sidebar.css', import.meta.url), 'utf8')).toContain('.shell.sidebar-right .sidebar .sidebar-dock svg { transform: scaleX(-1); }')
  })

  it('hides the sidebar on a ⌥-click on that button', () => {
    const { state } = fixture()
    const fold = elements(snapshotOf(state)).find((element) => element.type === 'button' && element.props['aria-label'] === 'Replier la barre')!
    ;(fold.props['onClick'] as (e: unknown) => void)({ altKey: true })
    expect(holder.calls).toEqual([['dispatch', { type: 'settings/update', patch: { sidebarVisible: false } }]])
  })

  it('opens « Barre de cette fenêtre » before the menu of the space on a right click on itself', () => {
    const { state } = fixture()
    const aside = elements(snapshotOf(state)).find((element) => element.type === 'aside')!
    ;(aside.props['onContextMenu'] as (e: unknown) => void)({ target: { closest: () => null }, preventDefault: noop })
    expect(holder.calls).toEqual([['showMenu', { kind: 'space', id: state.activeSpaceId, sidebar: true }]])
  })

  it('docks on a double-click on the edge that resizes it', () => {
    const { state } = fixture()
    const edge = elements(snapshotOf(state)).find((element) => element.props['className'] === 'resize-handle')!
    ;(edge.props['onDoubleClick'] as () => void)()
    expect(holder.calls).toEqual([['windowSidebar', { op: 'dock', docked: true }]])
  })
})

describe('a private tab in the folded column', () => {
  it('is said private in the name of its tile, which replaces what its badge says', () => {
    const { state, id } = fixture()
    const marked = { ...state, tabs: state.tabs.map((tab) => (tab.id === id('Drive') ? { ...tab, private: true } : tab)) }
    const drive = tiles(markupOf(snapshotOf(marked, { docked: true } as WindowSidebar))).find((tag) => attr(tag, 'data-tile') === `tab:${id('Drive')}`)!
    expect(attr(drive, 'aria-label')).toBe('Drive, onglet privé, onglet 3 sur 3')
  })
})

describe('a profile an extension holds to a proxy, in the folded column', () => {
  const routed = () => {
    const { state } = fixture()
    return { ...state, settings: { ...state.settings, profiles: { ...state.settings.profiles, default: { proxyPilot: { id: 'a'.repeat(32), name: 'Some VPN', server: 'proxy.example:443' } } } } }
  }
  const marks = (snapshot: UiSnapshot) => [...markupOf(snapshot).matchAll(/<button[^>]*class="dock-tool dock-proxy"[^>]*>/g)].map((match) => match[0])

  it('has the tunnel icon at its foot, named after the proxy', () => {
    const [mark, ...others] = marks(snapshotOf(routed(), { docked: true } as WindowSidebar))
    expect(others).toEqual([])
    expect(attr(mark!, 'aria-label')).toBe(t('sidebar.proxy-actif-name', { name: 'Some VPN' }))
    // The tunnel of the proxy, not the shield of the protection of the site (mock-up PX01).
    const whole = markupOf(snapshotOf(routed(), { docked: true } as WindowSidebar)).match(/<button[^>]*class="dock-tool dock-proxy"[\s\S]*?<\/button>/)![0]
    expect(whole).toContain(`d="${iconShapes('proxy')[0]!.props['d']}"`)
    expect(whole).not.toContain(`d="${iconShapes('shield')[0]!.props['d']}"`)
  })

  it('opens its popover in place on a click, without unfolding the sidebar', () => {
    const icon = elements(snapshotOf(routed(), { docked: true } as WindowSidebar)).find((element) => element.type === 'button' && element.props['className'] === 'dock-tool dock-proxy')!
    ;(icon.props['onClick'] as (event: unknown) => void)({ currentTarget: { getBoundingClientRect: () => ({ x: 4, y: 500, width: 32, height: 32 }) } })
    expect(holder.calls).toEqual([['openOverlay', { panel: 'proxy', anchor: { x: 4, y: 500, width: 32, height: 32 }, profileId: 'default' }]])
  })

  it('has none without a proxy, nor in a private window', () => {
    const docked = { docked: true } as WindowSidebar
    expect(marks(snapshotOf(fixture().state, docked))).toEqual([])
    expect(marks({ ...snapshotOf(routed(), docked), private: true })).toEqual([])
  })
})
