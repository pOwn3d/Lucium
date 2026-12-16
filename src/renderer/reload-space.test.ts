// Reloading one space only, with buttons whose difference is easy to tell. The buttons are the real
// sidebar's (drawn with no window, their handlers read from the elements it returns); the reload is the real method of the shell, on a stand-in for the window
// (browser.ts reaches Electron only when a method runs). The pure parts are measured in shared/reload-all.test.ts.
import { t } from '@shared/i18n'
import { readFileSync } from 'node:fs'
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { Window } from 'happy-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import { toastMessage } from '@shared/message-queue'
import { Messages } from './ui/Messages'
import { reloadAllNotice, reloadProgressNotice, scopedReloadNotice } from '@shared/reload-all'

/** What the sidebar asked of the bridge, and with what. */
const holder = vi.hoisted(() => ({ asked: [] as string[], args: [] as unknown[][] }))
vi.mock('./api', () => ({
  api: () =>
    new Proxy(
      {},
      {
        get: (_target, name: string) => (...args: unknown[]) => {
          holder.asked.push(name)
          holder.args.push(args)
        }
      }
    ),
  useSnapshot: () => null
}))
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))

import { Sidebar } from './Sidebar'
import { frenchSpaces } from '@shared/french-typography'

const { Browser } = await import('../main/shell/browser')
const shellMethods = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

/** Every element a tree draws, the function components called and what they return walked too. */
function expanded(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(expanded)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<Record<string, unknown>>
  const type = element.type as unknown
  // A memo component is its function under `type`.
  const component = typeof type === 'object' && type !== null && (type as { $$typeof?: symbol }).$$typeof === Symbol.for('react.memo') ? (type as { type: unknown }).type : type
  if (typeof component === 'function' && !(component as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent) {
    return [element, ...expanded((component as (props: unknown) => ReactNode)(element.props))]
  }
  return [element, ...expanded(element.props['children'] as ReactNode)]
}

describe('from the sidebar', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
    vi.stubGlobal('location', { hash: '' })
    setLanguage('fr')
    holder.asked.length = 0
    holder.args.length = 0
  })
  afterEach(() => vi.unstubAllGlobals())

  /** Every element the sidebar draws, with the setting that shows the buttons on or off, and what the snapshot says beside the state. */
  function drawn(shown: boolean, extra: (spaceId: string) => Record<string, unknown> = () => ({})): ReactElement<Record<string, unknown>>[] {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state: { ...state, settings: { ...state.settings, showReloadAllButton: shown } }, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false, ...extra(state.spaces[0]!.id) } as unknown as UiSnapshot
    let found: ReactElement<Record<string, unknown>>[] = []
    const Probe = (): null => {
      found = expanded(createElement(Sidebar, { snapshot, space: snapshot.state.spaces[0]! }))
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    return found
  }

  /** The buttons of the reloads at the top of the sidebar: the one of every space, then the one of this space. */
  function reloadButtons(shown: boolean, extra?: (spaceId: string) => Record<string, unknown>): ReactElement<Record<string, unknown>>[] {
    return drawn(shown, extra).filter((element) => element.type === 'button' && String(element.props['className']).includes('sidebar-reload-all'))
  }

  it('is asked by its own button, beside the one that reloads every space, and both wake the sleeping tabs too', () => {
    const [all, space] = reloadButtons(true)
    expect(all?.props['className']).toBe('icon sidebar-reload-all')
    expect(space?.props['className']).toBe('icon sidebar-reload-all sidebar-reload-space')
    ;(space!.props['onClick'] as () => void)()
    ;(all!.props['onClick'] as () => void)()
    expect(holder.asked).toEqual(['reloadSpaceTabs', 'reloadAllTabs'])
    // The button of every space says it is the button (ipc.ts then wakes the sleeping tabs whatever the setting); the channel of the space button always does.
    expect(holder.args).toEqual([[], [true]])
  })

  it('is at the top of the sidebar, after the button that hides it, and no longer in the row of Today', () => {
    const inside = (name: string): string[] => {
      const row = drawn(true).find((element) => element.props['className'] === name)!
      return expanded(row.props['children'] as ReactNode).filter((element) => element.type === 'button').map((element) => String(element.props['className']))
    }
    expect(inside('toolbar').slice(0, 3)).toEqual(['icon sidebar-toggle', 'icon sidebar-reload-all', 'icon sidebar-reload-all sidebar-reload-space'])
    expect(inside('today-head').join(' ')).not.toContain('sidebar-reload-all')
  })

  it('is where the engine check looks for it: its selectors find the two buttons, every space first', () => {
    const smoke = readFileSync(new URL('../main/smoke-reloadall.ts', import.meta.url), 'utf8')
    // The check names the button by its text key: the same key here, so that the selector is the one it runs.
    const key = 'sidebar.actualiser-tous-les-onglets-de-tous-les-espaces'
    expect(smoke).toContain(`const everyLabel = t('${key}')`)
    const buttonSelector = /const buttonSelector = `([^`]+)`/.exec(smoke)![1]!.replace('${everyLabel}', t(key))
    const rowSelector = /const rowSelector = '([^']+)'/.exec(smoke)?.[1] ?? ''
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state: { ...state, settings: { ...state.settings, showReloadAllButton: true } }, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
    const { document } = new Window()
    document.body.innerHTML = renderToStaticMarkup(createElement(Sidebar, { snapshot, space: snapshot.state.spaces[0]! }))
    expect(document.querySelectorAll(buttonSelector)).toHaveLength(1)
    expect([...document.querySelectorAll(rowSelector || 'none')].map((button) => button.getAttribute('aria-label'))).toEqual(['Actualiser les onglets de tous les espaces', 'Actualiser les onglets de cet espace seulement'])
  })

  it('takes further rows in a narrow sidebar when the toolbar is hidden, rather than running out of it', () => {
    const bar = (showToolbar: boolean): string => {
      const state = createInitialState({ now: 1, newId: () => 'id' })
      const snapshot = { state: { ...state, settings: { ...state.settings, showToolbar } }, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
      return /<div class="(toolbar[^"]*)"/.exec(renderToStaticMarkup(createElement(Sidebar, { snapshot, space: snapshot.state.spaces[0]! })))![1]!
    }
    expect(bar(false)).toBe('toolbar wraps')
    expect(bar(true)).toBe('toolbar')
    const css = readFileSync(new URL('./sidebar.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.sidebar \.toolbar\.wraps[^{}]*\{[^}]*flex-wrap: wrap;[^}]*height: auto;/)
    expect(css).toMatch(/\.toolbar\.wraps > \*[^{}]*\{ flex-shrink: 0; \}/)
    expect(css).toMatch(/\.toolbar\.wraps > button \{ flex: 1 0 24px; max-width: 32px; \}/)
    expect(css).toMatch(/\.toolbar\.wraps browser-action-list \{[^}]*flex-wrap: wrap;/)
  })

  it('leaves the single row of an overlay window with the sidebar at the right as it was: no rule of the further rows reaches its buttons', () => {
    // Every selector of the sheet that speaks of the further rows, matched on the toolbar as each window draws it.
    const css = readFileSync(new URL('./sidebar.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap((rule) => rule[1]!.split(',').map((one) => one.trim())).filter((one) => one.includes('.toolbar.wraps'))
    const reached = (controls: string, side: string): string[] => {
      const { document } = new Window()
      document.documentElement.setAttribute('data-controls', controls)
      document.body.innerHTML = `<div class="shell ${side}"><aside class="sidebar"><div class="toolbar wraps"><button></button><browser-action-list></browser-action-list></div></aside></div>`
      return selectors.filter((selector) => [...document.querySelectorAll('*')].some((element) => element.matches(selector)))
    }
    expect(reached('overlay', 'sidebar-right')).toEqual([])
    // Everywhere else each of them does: the shrinking, the 24 px and the list of the extensions come with the rows.
    for (const [controls, side] of [['overlay', 'sidebar-left'], ['lights', 'sidebar-right'], ['lights', 'sidebar-left']] as const) {
      for (const part of ['.toolbar.wraps > *', '.toolbar.wraps > button', '.toolbar.wraps browser-action-list']) {
        expect(reached(controls, side).some((selector) => selector.endsWith(part))).toBe(true)
      }
    }
  })

  it('has its own drawing, so the two scopes are told apart without hovering', () => {
    const [all, space] = reloadButtons(true).map((button) => renderToStaticMarkup(createElement('span', null, button.props['children'] as ReactNode)))
    expect(all).toContain('<path')
    expect(space).toContain('<path')
    expect(all).not.toBe(space)
  })

  it('turns while its run goes on, fills its bar and says how far it is and that a click offers to stop it; the other one stays as it is', () => {
    const [all, space] = reloadButtons(true, () => ({ reloadRun: { done: 27, total: 135, phase: 'sleeping' } }))
    expect(all?.props['className']).toBe('icon sidebar-reload-all busy')
    expect(all?.props['aria-label']).toBe(frenchSpaces('Actualisation en cours : 27 sur 135. Un clic propose de l’arrêter.'))
    expect(all?.props['title']).toBe(all?.props['aria-label'])
    expect(all?.props['style']).toEqual({ '--reload-progress': 0.2 })
    expect(space?.props['className']).toBe('icon sidebar-reload-all sidebar-reload-space')
    expect(space?.props['aria-label']).toBe('Actualiser les onglets de cet espace seulement')
    // A click while it turns asks the shell again, which brings back the notice with « Arrêter » (reload-all-run.test.ts).
    ;(all!.props['onClick'] as () => void)()
    expect(holder.asked).toEqual(['reloadAllTabs'])
  })

  it('turns as the button of the space when the run is the one of the space on screen, and says when the run is stopping', () => {
    const [all, space] = reloadButtons(true, (spaceId) => ({ reloadRun: { done: 3, total: 4, phase: 'awake', spaceId, stopping: true } }))
    expect(all?.props['className']).toBe('icon sidebar-reload-all')
    expect(space?.props['className']).toBe('icon sidebar-reload-all sidebar-reload-space busy')
    expect(space?.props['aria-label']).toBe('Arrêt de l’actualisation…')
  })

  it('shows in its notice the line of the phase and a bar in place of the time line', () => {
    const toast = { id: 1, message: 'Actualisation des onglets : 27 sur 135…', detail: frenchSpaces('Onglets en veille : réveil et actualisation'), progress: { done: 27, total: 135 }, durationMs: 600_000, action: 'Arrêter' }
    // The notice is drawn by the message over the page: the phase is in its text, the bar is its progress line.
    const message = toastMessage(toast)
    expect(message.text).toContain(frenchSpaces('Onglets en veille : réveil et actualisation'))
    expect(message.progress).toEqual({ done: 27, total: 135 })
    const html = renderToStaticMarkup(createElement(Messages, { messages: [message], onDismiss: () => undefined, onAction: () => undefined, onHold: () => undefined, closeLabel: 'Fermer' }))
    expect(html).toContain('lu-message-progress')
    expect(html).toContain('--lu-progress:0.2')
    // A notice with no job has no bar.
    const plain = renderToStaticMarkup(createElement(Messages, { messages: [toastMessage({ id: 2, message: 'Onglet archivé', durationMs: 5000 })], onDismiss: () => undefined, onAction: () => undefined, onHold: () => undefined, closeLabel: 'Fermer' }))
    expect(plain).not.toContain('lu-message-progress')
  })

  it('has no button while the setting is off', () => {
    expect(reloadButtons(false)).toEqual([])
  })
})

describe('in the shell', () => {
  /** A window with tabs in two spaces, every page in memory and none being edited; Travail is on screen. */
  function shell() {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    let state = createInitialState(ctx)
    const work = state.spaces[0]!.id
    state = reduce(state, { type: 'space/update', id: work, patch: { name: 'Travail' } }, ctx)
    state = reduce(state, { type: 'space/create', name: 'Perso', emoji: '🏡', hue: 100 }, ctx)
    const home = state.spaces[1]!.id
    for (const [spaceId, url] of [[work, 'https://a.example/'], [home, 'https://b.example/'], [work, 'https://c.example/']] as const) state = reduce(state, { type: 'tab/open', url, spaceId, background: true }, ctx)
    state = reduce(state, { type: 'space/select', id: work }, ctx)
    const reloaded: string[] = []
    const toasts: string[] = []
    const pages = new Map(state.tabs.map((tab) => [tab.id, { reload: () => void reloaded.push(tab.url) }]))
    const self: Record<string, unknown> = {
      reloadRun: null,
      reloadEnded: null,
      deadFound: [],
      deadAnswered: new Set<string>(),
      toast: null,
      publish: () => undefined,
      publishQueue: { soon: () => undefined },
      store: { get: () => state },
      pages,
      frozen: new Set<string>(),
      pageIsBeingEdited: async () => false,
      sleepingTabIds: () => [],
      // One window: the pages are its own, and none is locked.
      isTabLocked: () => false,
      ownerOf: (id: string) => (pages.has(id) ? self : undefined),
      showToast: (message: string) => {
        toasts.push(message)
        self['toast'] = { id: toasts.length, message }
      },
      reviseToast: () => false,
      // The sites that no longer answer are looked for in reload-all-run.test.ts.
      lookAtReloaded: async () => undefined,
      tellDeadTabs: () => undefined,
      offerFound: () => undefined
    }
    self['group'] = new Set([self])
    for (const name of ['runReload', 'startTurn', 'stepReload', 'publishMarks', 'keepLastMarks', 'tellReloadProgress', 'runNotice', 'showStopNotice', 'scopedNotice', 'spaceNameOf']) self[name] = shellMethods[name]
    const reload = (onlySpace: boolean) => shellMethods['reloadAllTabs']!.call(self, 0, false, onlySpace) as Promise<{ reloaded: number }>
    return { reload, reloaded, toasts }
  }

  it('reloads the tabs of the space on screen only, and says which space in its notice', async () => {
    const window = shell()
    expect(await window.reload(true)).toMatchObject({ reloaded: 2 })
    expect(window.reloaded).toEqual(['https://a.example/', 'https://c.example/'])
    // At the click, then at the end: both name the space.
    expect(window.toasts).toEqual([scopedReloadNotice('Travail', reloadProgressNotice(0, 2)), scopedReloadNotice('Travail', reloadAllNotice(2, 0, 0))])
  })

  it('reloads the tabs of every space for the other button, with the notice of every space', async () => {
    const window = shell()
    expect(await window.reload(false)).toMatchObject({ reloaded: 3 })
    expect([...window.reloaded].sort()).toEqual(['https://a.example/', 'https://b.example/', 'https://c.example/'])
    expect(window.toasts).toEqual([reloadProgressNotice(0, 3), reloadAllNotice(3, 0, 0)])
  })
})
