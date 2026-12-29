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

function rig() {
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
  const fake = fakeBrowser({ store, closeNoticeShown: false, pages: new Map(), isPrivate: () => false, tabsShownInGroup: () => [], showToast: (message: string) => void toasts.push(message) })
  fake.self['leader'] = fake.self
  const dispatch = (action: Action) => shell['dispatch']!.call(fake.self, action)
  return { dispatch, toasts, tabs: () => state.tabs.map((tab) => tab.id), archived: () => state.archive.length }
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
