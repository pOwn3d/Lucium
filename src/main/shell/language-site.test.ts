// The language of a site, in the shell: the engine is given the new privacy options as soon as the choice changes (first choice, another language,
// back to Lucium's), from a normal window and from a private one. Without that the header hook keeps the old choice until another setting moves.
// The real `dispatch`, `configureBlocker` and `configurePrivacy` of the shell, on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import type { PrivacyOptions } from '@shared/privacy'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ configure: vi.fn(), verdict: () => false }) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let counter = 0
const ctx = { now: 1, newId: () => `id${++counter}` }

function window(isPrivate: boolean) {
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://example.org/' }, ctx)
  const fake: ReturnType<typeof fakeBrowser> = fakeBrowser({
    isPrivate: () => isPrivate,
    store: { get: () => state, root: () => ({ get: () => state }), dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
    closedHistoryCtx: () => ctx,
    group: new Set(),
    extraBlockedHosts: [],
    containerScopes: new Map(),
    privateScopes: new Map(),
    configureBlocker: () => shell.configureBlocker!.call(fake.self),
    configurePrivacy: () => shell.configurePrivacy!.call(fake.self),
    requestFilter: () => null
  })
  const dispatch = (action: Action) => shell.dispatch!.call(fake.self, action)
  /** The language of each host in the options the engine was last given; `calls` counts the times it was given any. */
  const engine = () => {
    const given = fake.calls.filter((call) => call.name === 'engine.setPrivacy')
    return { calls: given.length, language: (given.at(-1)?.args[0] as PrivacyOptions | null | undefined)?.siteLanguage }
  }
  // As at the start of the window: the engine has the options of the settings as they are.
  shell.configureBlocker!.call(fake.self)
  return { fake, dispatch, engine, state: () => state }
}

describe.each([['a normal window', false], ['a private window', true]] as const)('the shell applies the language of a site in %s', (_name, isPrivate) => {
  it('gives the engine the first choice, another language, then the withdrawal', () => {
    const w = window(isPrivate)
    const start = w.engine().calls
    w.dispatch({ type: 'language/site', site: 'https://example.org/', language: 'de' })
    expect(w.engine()).toEqual({ calls: start + 1, language: { 'example.org': 'de' } })
    w.dispatch({ type: 'language/site', site: 'example.org', language: 'it' })
    expect(w.engine()).toEqual({ calls: start + 2, language: { 'example.org': 'it' } })
    w.dispatch({ type: 'language/site', site: 'example.org', language: null })
    expect(w.engine()).toEqual({ calls: start + 3, language: undefined })
  })

  it('gives the engine nothing new for a choice that changes nothing', () => {
    const w = window(isPrivate)
    const start = w.engine().calls
    w.dispatch({ type: 'language/site', site: 'example.org', language: null })
    w.dispatch({ type: 'language/site', site: 'lucium://settings', language: 'de' })
    expect(w.engine().calls).toBe(start)
  })
})

describe('a language that changes by another road than the panel of the site', () => {
  it('reaches the engine when a saved state is restored', () => {
    const w = window(false)
    const saved = { ...w.state(), settings: { ...w.state().settings, siteLanguage: { 'example.org': 'de' } } }
    w.dispatch({ type: 'state/restore', state: saved })
    expect(w.engine().language).toEqual({ 'example.org': 'de' })
  })

  it('reaches the engine of a private window that follows the main window', () => {
    const w = window(true)
    shell.inheritSettings!.call(w.fake.self, { ...w.state().settings, siteLanguage: { 'example.org': 'de' } })
    expect(w.engine().language).toEqual({ 'example.org': 'de' })
  })
})
