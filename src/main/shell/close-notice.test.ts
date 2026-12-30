// « Onglet fermé, rangé dans l'archive » (UX-40): said for the first tab closed in a session, not at each ⌘W. The real `dispatch` of the shell over the
// real reducer.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action, type Ctx } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { t } from '@shared/i18n'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function rig(over: { private?: boolean } = {}) {
  let n = 0
  const ctx: Ctx = { now: 1_000, newId: () => `t${++n}` }
  let state: SidebarState = createInitialState(ctx)
  for (const name of ['a', 'b', 'c']) state = reduce(state, { type: 'tab/open', url: `https://${name}.example/` }, ctx)
  const store = {
    get: () => state,
    root: () => store,
    dispatch: (action: Action) => {
      state = reduce(state, action, ctx)
    }
  }
  const toasts: string[] = []
  const actions: Array<{ label: string; run: () => void } | undefined> = []
  const opened: unknown[] = []
  const fake = fakeBrowser({ store, closeNoticeShown: false, quietFavorite: null, sidebarTrace: { during: (_cause: string, run: () => void) => run() }, sayHowToShowSidebar: shell['sayHowToShowSidebar'], openOverlay: (request: unknown) => void opened.push(request), dispatch: shell['dispatch'], pages: new Map(), isPrivate: () => over.private === true, tabsShownInGroup: () => [], showToast: (message: string, action?: { label: string; run: () => void }) => (toasts.push(message), void actions.push(action)) })
  fake.self['leader'] = fake.self
  const dispatch = (action: Action) => shell['dispatch']!.call(fake.self, action)
  return { dispatch, toasts, actions, opened, favorites: () => state.favorites.length, toggleSidebar: () => shell['toggleSidebar']!.call(fake.self), sidebar: () => state.settings.sidebarVisible, tabs: () => state.tabs.map((tab) => tab.id), archived: () => state.archive.length }
}

describe('the notice of a closed tab', () => {
  it('is said once in a session: the next tabs close in silence, and are in the archive all the same', () => {
    const r = rig()
    for (const id of r.tabs()) r.dispatch({ type: 'tab/archive', id })
    expect(r.archived()).toBe(3)
    expect(r.toasts).toEqual([t('browser.onglet-archive')])
  })

  it('is said each time for a pinned tab taken out: the row the person kept is gone', () => {
    const r = rig()
    const [first, second] = r.tabs()
    for (const id of [first!, second!]) {
      r.dispatch({ type: 'tab/pin', id })
      r.dispatch({ type: 'tab/remove-pinned', id })
    }
    expect(r.toasts).toEqual([t('browser.onglet-archive'), t('browser.onglet-archive')])
  })
})

describe('the notice of a favourite', () => {
  it('is said when it is added, and its « Annuler » ends there', () => {
    const r = rig()
    r.dispatch({ type: 'favorite/add', url: 'https://a.example/', title: 'a' })
    expect(r.toasts).toEqual([t('browser.ajoute-aux-favoris')])
    r.actions[0]!.run()
    expect(r.favorites()).toBe(0)
    expect(r.toasts).toHaveLength(1)
  })
})

describe('the first ⌘S', () => {
  it('says once how the sidebar comes back, with the way to change the key', () => {
    const r = rig()
    r.toggleSidebar()
    expect(r.sidebar()).toBe(false)
    expect(r.toasts).toHaveLength(1)
    expect(r.toasts[0]).toContain(process.platform === 'darwin' ? '⌘S' : 'Ctrl+S')
    r.actions[0]!.run()
    expect(r.opened).toEqual([{ panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' }])
    r.toggleSidebar()
    r.toggleSidebar()
    expect(r.toasts).toHaveLength(1)
  })

  it('says nothing for a key the person chose, nor in a private window', () => {
    const chosen = rig()
    chosen.dispatch({ type: 'settings/update', patch: { keyBindings: { toggleSidebar: 'CmdOrCtrl+Shift+S' } } })
    chosen.toggleSidebar()
    const secret = rig({ private: true })
    secret.toggleSidebar()
    expect([chosen.toasts, secret.toasts]).toEqual([[], []])
  })
})
