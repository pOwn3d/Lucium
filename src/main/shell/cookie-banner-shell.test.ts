// What a window does with the cookie banner of a tab: it keeps what the page guard says until the next document, says the first refusal
// once, and reloads the tab when the user asks to see the banner.

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const showBanner = vi.fn()

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../blocking', () => ({ blockingService: () => ({ showBanner, subscribe: () => () => {} }) }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function windowWith(options: { settings?: Partial<Settings>; private?: boolean; visible?: boolean; toast?: boolean; locked?: boolean; privateWindow?: boolean } = {}) {
  const tab = { id: 'a', url: 'https://news.test/x', ...(options.private ? { private: true } : {}) }
  const dispatch = vi.fn()
  const showToast = vi.fn()
  const openOverlay = vi.fn()
  const reload = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => ({ tabs: [tab], settings: { ...defaultSettings(), ...options.settings } }) },
    visible: new Set(options.visible === false ? [] : ['a']),
    toast: options.toast ? {} : null,
    pages: new Map([['a', { reload }]]),
    isTabLocked: () => options.locked === true,
    isPrivate: () => options.privateWindow === true,
    dispatch,
    showToast,
    openOverlay
  })
  return { dispatch, showToast, openOverlay, reload, run: (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args) }
}

describe('the notice of the first refused banner', () => {
  it('is shown once, with the site and the way to the setting', () => {
    const w = windowWith()
    w.run('noteRefusedBanner', 'a')
    expect(w.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { cookieRefusalNoticeSeen: true } })
    const [message, action] = w.showToast.mock.calls[0] as [string, { run(): void }]
    expect(message).toContain('news.test')
    action.run()
    expect(w.openOverlay).toHaveBeenCalledWith({ panel: 'settings', pane: 'protection' })
  })

  it.each([
    ['once seen', { settings: { cookieRefusalNoticeSeen: true } }],
    ['for a private tab', { private: true }],
    ['for a tab behind', { visible: false }],
    ['in a private window', { privateWindow: true }],
    ['over another notice', { toast: true }]
  ])('is not shown %s', (_what, options) => {
    const w = windowWith(options)
    w.run('noteRefusedBanner', 'a')
    expect(w.showToast).not.toHaveBeenCalled()
    expect(w.dispatch).not.toHaveBeenCalled()
  })
})

describe('« Afficher le bandeau »', () => {
  it('tells the blocker and reloads the tab', () => {
    showBanner.mockReset()
    const w = windowWith()
    w.run('showCookieBanner', 'a')
    expect(showBanner).toHaveBeenCalledWith('a', 'https://news.test/x')
    expect(w.reload).toHaveBeenCalled()
  })

  it.each([['a locked tab', { locked: true }, 'a'], ['a tab the window does not hold', {}, 'z']] as const)('does nothing for %s', (_what, options, id) => {
    showBanner.mockReset()
    const w = windowWith(options)
    w.run('showCookieBanner', id)
    expect(showBanner).not.toHaveBeenCalled()
    expect(w.reload).not.toHaveBeenCalled()
  })
})
