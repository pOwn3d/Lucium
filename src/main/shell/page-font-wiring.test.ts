// The imposed font (shared/page-font.ts) as a page receives it, through `applyBoost` of browser-site.ts, on a stand-in for the window.

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings, type SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { cleanBoost } from '@shared/sidebar-state'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../userscripts', () => ({ userScripts: () => ({ matching: () => [], recordFailure: () => undefined }) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function cssOf(settings: Partial<Settings>, tab: { url: string; private?: boolean }, tweakFont?: string): string {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  const boosts = tweakFont ? [cleanBoost({ id: 'b1', host: 'site.example', fontFamily: tweakFont }, () => 'b1')!] : []
  const state = { ...base, tabs: [{ id: 't1', title: 'T', ...tab }] as SidebarState['tabs'], boosts, settings: { ...defaultSettings(), boostsEnabled: true, ...settings } }
  const page = { documentUrl: () => tab.url, applyCss: vi.fn(), setZoom: vi.fn(), runScript: vi.fn() }
  const fake: ReturnType<typeof fakeBrowser> = fakeBrowser({
    store: { get: () => state },
    pages: new Map([['t1', page]]),
    volatileZoom: new Map(),
    giveFonts: async () => {},
    boostsFor: (t: unknown) => shell.boostsFor!.call(fake.self, t)
  })
  shell.applyBoost!.call(fake.self, 't1', false)
  return page.applyCss.mock.lastCall![0] as string
}

const url = 'https://site.example/page'

describe('the imposed font on a page', () => {
  it('is in the styles of a page, a private tab included, and absent while off or excepted', () => {
    expect(cssOf({ pageFont: 'verdana' }, { url })).toContain('Verdana')
    expect(cssOf({ pageFont: 'verdana' }, { url, private: true })).toContain('Verdana')
    expect(cssOf({}, { url })).toBe('')
    expect(cssOf({ pageFont: 'verdana', pageFontExceptions: ['site.example'] }, { url })).toBe('')
  })

  it('gives way to a Tweak of the site that chose its own font', () => {
    const css = cssOf({ pageFont: 'verdana' }, { url }, 'georgia')
    expect(css).toContain('Georgia')
    expect(css).not.toContain('Verdana')
  })

  it('reaches the open pages when the setting changes', () => {
    const refreshed = vi.fn()
    const browser = { group: new Set([{ refreshBoostsHere: refreshed }]) }
    shell.refreshPageFont!.call(browser as never)
    expect(refreshed).toHaveBeenCalledWith([], false)
  })
})

describe('a change of the imposed font or of its exceptions, sent by the settings', () => {
  it.each([
    ['the font', { pageFont: 'verdana' }],
    ['the exceptions', { pageFontExceptions: ['site.example'] }]
  ] as const)('gives the open pages of every window their styles again: %s', (_name, patch) => {
    let state = createInitialState({ now: 0, newId: () => 'x' })
    const ctx = { now: 1, newId: () => 'y' }
    const windows = [vi.fn(), vi.fn()]
    const fake: ReturnType<typeof fakeBrowser> = fakeBrowser({
      isPrivate: () => false,
      store: { get: () => state, root: () => ({ get: () => state }), dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
      closedHistoryCtx: () => ctx,
      pages: new Map(),
      group: new Set(windows.map((refreshBoostsHere) => ({ refreshBoostsHere, applySiteMutes: () => undefined }))),
      reopenedWithHistory: () => null,
      reopened: { begin: () => null, end: () => undefined },
      refreshPageFont: shell.refreshPageFont
    })
    shell.dispatch!.call(fake.self, { type: 'settings/update', patch })
    for (const refreshed of windows) expect(refreshed).toHaveBeenCalledExactlyOnceWith([], false)
  })
})
