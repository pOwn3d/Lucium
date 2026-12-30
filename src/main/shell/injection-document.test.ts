// The Tweaks and the user scripts are chosen from the address kept for the tab, which does not follow a tab of the web that lands on a page of
// an extension, and Electron runs a script in whatever document is there when it gets to it. The document itself is asked, at the moment the
// script runs: it is evaluated here as the page would, against the `location` of each document it could land in.

import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { cleanBoost } from '@shared/sidebar-state'
import type { UserScript } from '@shared/userscript'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const manager = vi.hoisted(() => ({ matching: vi.fn(), recordFailure: vi.fn() }))
vi.mock('../userscripts', () => ({ userScripts: () => manager }))
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const SITE = 'https://site.example/page'
const boost = { ...cleanBoost({ host: 'site.example', js: 'ran.push("tweak")', jsEnabled: true } as never, () => 'b1'), enabled: true }
const script = { id: 'u1', name: 'A script', source: 'ran.push("user")', enabled: true, allowPrivate: false, matches: ['https://site.example/*'], excludes: [], runAt: 'document-end' } as unknown as UserScript

/** What the two ways of injecting hand to the page for a tab whose state says it is on the site. */
function injected(document = SITE, sources = { tweak: boost.js, user: script.source }, tweak: object = {}, address = SITE): { sent: string[]; css: string } {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  const state = { ...base, tabs: [{ id: 't1', url: address, title: 'T' }], boosts: [{ ...boost, js: sources.tweak, css: 'body { color: red }', ...tweak }], settings: { ...defaultSettings(), boostsEnabled: true, userScripts: true } }
  const sent: string[] = []
  const page = { id: 1, documentUrl: () => document, applyCss: vi.fn(), setZoom: vi.fn(), runScript: (js: string) => sent.push(js), evaluate: async (js: string) => void sent.push(js) }
  manager.matching.mockReturnValue([{ ...script, source: sources.user }])
  const fake: ReturnType<typeof fakeBrowser> = fakeBrowser({
    store: { get: () => state },
    pages: new Map([['t1', page]]),
    volatileZoom: new Map(),
    isPrivate: () => false,
    boostsFor: (tab: unknown) => shell.boostsFor!.call(fake.self, tab)
  })
  shell.applyBoost!.call(fake.self, 't1', true)
  shell.applyUserScripts!.call(fake.self, 't1')
  return { sent, css: page.applyCss.mock.lastCall![0] as string }
}

/** The document changes after the injection was asked for: the scripts are chosen on the site, and run at `address`. */
function ranOn(address: string, scripts: string[] = injected().sent, secretField = false): string[] {
  const ran: string[] = []
  const { protocol, hostname } = new URL(address)
  for (const js of scripts) runInNewContext(js, { ran, location: { protocol, hostname }, window: {}, console, document: { readyState: 'complete', querySelector: () => (secretField ? {} : null) } })
  return ran
}

describe('the scripts chosen for a site', () => {
  it.each([SITE, 'http://site.example/', 'https://site.example/other'])('run in a document of that site (%s)', (address) => {
    expect(ranOn(address)).toEqual(['tweak', 'user'])
  })

  it.each([
    'chrome-extension://abcdefghijklmnop/page.html',
    'chrome-extension://site.example/page.html',
    'chrome-error://chromewebdata/',
    'file:///Users/someone/page.html',
    'https://other.example/'
  ])('do not run in another document (%s)', (address) => {
    expect(ranOn(address)).toEqual([])
  })
})

describe('what a script cannot do to the guard', () => {
  it('a script that closes the block of the guard is not sent at all, and the failure is kept', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    manager.recordFailure.mockReset()
    const { sent } = injected(SITE, { tweak: '}\n{ ran.push("outside")', user: '}).call(window) } } }\n{ ran.push("outside")' })
    expect(sent).toEqual([])
    expect(manager.recordFailure).toHaveBeenCalledWith('u1', expect.stringContaining('Unexpected'))
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('[boost]'), expect.stringContaining('Unexpected'))
  })

  it('a script that asks for strict mode keeps it', () => {
    const { sent } = injected(SITE, { tweak: '// a comment\n"use strict"\nran.push(String((function () { return this === undefined })()))', user: script.source })
    expect(ranOn(SITE, sent)).toEqual(['true', 'user'])
  })
})

describe('the sensitive pages', () => {
  it('a user script does not start on a page with a password or a card field; a Tweak the person wrote still does', () => {
    expect(ranOn(SITE, injected().sent, true)).toEqual(['tweak'])
  })

  it('a script that came with an imported Tweak does not start there either', () => {
    expect(ranOn(SITE, injected(SITE, undefined, { foreignScript: true }).sent, true)).toEqual([])
  })

  it('is not sent at all to a listed site or a sign-in address, the one of the person still is', () => {
    const address = 'https://site.example/login'
    expect(ranOn(address, injected(address, undefined, { foreignScript: true }, address).sent)).toEqual(['user'])
    expect(ranOn(address, injected(address, undefined, {}, address).sent)).toEqual(['tweak', 'user'])
  })
})

describe('the stylesheet of a Tweak', () => {
  it('is given to a document of the site', () => {
    expect(injected().css).toContain('color: red')
  })

  it.each(['chrome-extension://abcdefghijklmnop/page.html', 'https://other.example/', ''])('is not given to another document (%s)', (document) => {
    expect(injected(document).css).toBe('')
  })
})
