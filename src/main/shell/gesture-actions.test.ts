// What a drawn gesture asks of the window, for the actions bound by the person. The real methods of the shell run on a stand-in for the window.

import { describe, expect, it, vi } from 'vitest'
import type { GestureChoice } from '@shared/gestures'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { createGuestState } from '@shared/guest-window'
import { createPrivateState, privateAction } from '@shared/private-window'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { syncHost } from './sync-host.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function draw(action: GestureChoice, formKept?: boolean) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state: SidebarState = createInitialState(ctx)
  const apply = (a: Action): void => void (state = reduce(state, a, ctx))
  apply({ type: 'settings/update', patch: { mouseGestures: true, mouseGestureActions: { UD: action } } })
  apply({ type: 'tab/open', url: 'https://a.example/' })
  apply({ type: 'tab/open', url: 'https://b.example/' })
  const tab = state.tabs.find((t) => t.url === 'https://b.example/')!
  const overlays: unknown[] = []
  const reload = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => state },
    dispatch: apply,
    visible: new Set([tab.id]),
    pages: new Map([[tab.id, { reload, ...(formKept === undefined ? {} : { tellFormKept: () => formKept }) }]]),
    openOverlay: (request: unknown) => void overlays.push(request),
    runGesture: shell['runGesture']
  })
  shell['onToolMessage']!.call(fake.self, tab.id, { tool: 'gesture', path: 'UD' })
  return { state: () => state, tab, overlays, reload }
}

describe('a gesture bound to another action', () => {
  it('closes the other tabs of the day', () => {
    const w = draw('close-others')
    expect(w.state().tabs.map((t) => t.id)).toEqual([w.tab.id])
    expect(w.reload).not.toHaveBeenCalled()
  })

  it('reloads the page, except the answer to a form, which is not sent again', () => {
    expect(draw('reload').reload).toHaveBeenCalledTimes(1)
    expect(draw('reload', false).reload).toHaveBeenCalledTimes(1)
    expect(draw('reload', true).reload).not.toHaveBeenCalled()
  })

  it('pins the tab', () => {
    const w = draw('pin')
    expect(w.state().tabs.find((t) => t.id === w.tab.id)!.pinned).toBe(true)
  })

  it('opens the search in the page', () => {
    expect(draw('find').overlays).toEqual([{ panel: 'find' }])
  })

  it('does nothing once switched off', () => {
    const w = draw('none')
    expect(w.reload).not.toHaveBeenCalled()
    expect(w.overlays).toEqual([])
    expect(w.state().tabs).toHaveLength(2)
  })
})

describe('caret browsing in a window', () => {
  it('is switched by the command, said in a notice, and given to every live page', () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    let state: SidebarState = createInitialState(ctx)
    const given: boolean[] = []
    const toasts: string[] = []
    const fake = fakeBrowser({
      store: { get: () => state },
      dispatch: (a: Action) => void (state = reduce(state, a, ctx)),
      pages: new Map([['a', { setCaretBrowsing: (on: boolean) => void given.push(on) }]]),
      showToast: (message: string) => void toasts.push(message)
    })
    expect(state.settings.caretBrowsing).toBe(false)
    shell['toggleCaretBrowsing']!.call(fake.self)
    shell['refreshCaretBrowsing']!.call(fake.self)
    shell['toggleCaretBrowsing']!.call(fake.self)
    shell['refreshCaretBrowsing']!.call(fake.self)
    expect(given).toEqual([true, false])
    expect(toasts).toEqual(['Navigation au curseur activée (F7 pour la désactiver)', 'Navigation au curseur désactivée'])
  })
})

// A private or guest window refuses every setting but its own: the command must still do what its notice says.
describe.each([
  ['private', createPrivateState],
  ['guest', createGuestState]
])('caret browsing in a %s window', (_kind, create) => {
  it('is switched for that window, as the notice says', () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    let state: SidebarState = create(createInitialState(ctx), ctx)
    const toasts: string[] = []
    const fake = fakeBrowser({
      store: { get: () => state },
      dispatch: (a: Action) => {
        const allowed = privateAction(a)
        if (allowed) state = reduce(state, allowed, ctx)
      },
      showToast: (message: string) => void toasts.push(message)
    })
    shell['toggleCaretBrowsing']!.call(fake.self)
    expect(state.settings.caretBrowsing).toBe(true)
    shell['toggleCaretBrowsing']!.call(fake.self)
    expect(state.settings.caretBrowsing).toBe(false)
    expect(toasts).toEqual(['Navigation au curseur activée (F7 pour la désactiver)', 'Navigation au curseur désactivée'])
  })
})

describe('caret browsing and the pages of a window', () => {
  it('reaches the pages when the window is reconciled with its state, the one made just then included', () => {
    const given: boolean[] = []
    const host = syncHost(['https://a.example/'], (tab, pages) => void pages.set(tab.id, { setCaretBrowsing: (on: boolean) => void given.push(on), focus: () => undefined }), {
      refreshCaretBrowsing: shell['refreshCaretBrowsing']
    })
    const state = host.state()
    host.fake.self['store'] = { get: () => ({ ...state, settings: { ...state.settings, caretBrowsing: true } }) }
    shell['sync']!.call(host.fake.self)
    expect(given).toEqual([true])
  })
})
