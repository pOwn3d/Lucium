// « Vider le cache du site et actualiser » asks before it clears anything, whichever way in: the button of the toolbar, the entry of View, ⌥⌘R. The real
// menu and the real methods of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import type { AskSheetContent } from '@shared/ask-sheet'
import { setLanguage, t } from '@shared/i18n'
import { formatBytes } from '@shared/cookies'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const box = vi.hoisted(() => ({ response: 1, asked: [] as unknown[] }))

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = {
    Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} },
    dialog: { showMessageBox: async (_window: unknown, options: unknown) => (box.asked.push(options), { response: box.response, checkboxChecked: false }) }
  }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

const { Browser } = await import('./browser')
const { EphemeralScope } = await import('../engine/ephemeral-scope')
const { buildMenu } = await import('./menu')
const shell = methodsOf(Browser.prototype)

interface Item {
  label?: string
  accelerator?: string
  click?: () => void
  submenu?: Item[]
}
const flat = (items: Item[]): Item[] => items.flatMap((item) => (item.submenu ? flat(item.submenu) : [item]))

/** A window on a page of the web. `answer` is the button of the drawn dialog, or `null` when the window cannot draw it (the box of the system). */
function open(answer: number | null | Promise<number>, measure: () => Promise<{ cacheBytes: number }> = async () => ({ cacheBytes: 3 * 1024 * 1024 })) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://site.example/page' }, ctx)
  const id = state.tabs.at(-1)!.id
  const cleared = vi.fn(async () => [])
  const reload = vi.fn()
  const sheets: AskSheetContent[] = []
  const fake = fakeBrowser({
    store: { get: () => state },
    isPrivate: () => false,
    followPaneFocus: () => undefined,
    activePage: () => ({}),
    engineOf: () => ({ clearSiteData: cleared, countProfileData: measure }),
    profileCacheBytes: shell['profileCacheBytes'],
    pages: new Map([[id, { reloadIgnoringCache: reload }]]),
    runtime: { tabs: { [id]: {} } },
    win: { isDestroyed: () => false },
    cacheAsking: false,
    nav: shell['nav'],
    clearSiteCacheAndReload: shell['clearSiteCacheAndReload'],
    confirmClearSiteCache: shell['confirmClearSiteCache'],
    markCache: shell['markCache'],
    publish: () => undefined,
    askSheet: (content: AskSheetContent) => (sheets.push(content), answer === null ? null : Promise.resolve(answer).then((response) => ({ response, checked: false })))
  })
  const nav = (): void => void shell['nav']!.call(fake.self, 'purge')
  const menuBrowser = new Proxy({ nav: (command: string) => void shell['nav']!.call(fake.self, command), menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : () => false)
  })
  const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : () => {})
  })
  const menu = (): Item[] => flat(buildMenu(menuBrowser as never, { get: () => state } as never, actions as never) as unknown as Item[])
  const entries = {
    // The button sends the command « purge » (toolbar-layout.test.ts), which the main process hands to `nav`.
    'the button of the toolbar': nav,
    'the entry of View': () => menu().find((item) => item.label === 'Vider le cache du site et actualiser')!.click!(),
    '⌥⌘R': () => menu().find((item) => item.accelerator === 'CmdOrCtrl+Alt+R')!.click!()
  }
  const goTo = (url: string): void => void (state = { ...state, tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, url } : tab)) })
  return { entries, nav, cleared, reload, sheets, goTo }
}

const settled = () => new Promise((resolve) => setTimeout(resolve))
const WAYS = ['the button of the toolbar', 'the entry of View', '⌥⌘R'] as const

beforeEach(() => {
  box.response = 1
  box.asked = []
})

describe('the question before the cache of a site is cleared', () => {
  it.each(WAYS)('%s: asks, with « Annuler » as the default, and clears nothing when cancelled', async (way) => {
    const { entries, cleared, reload, sheets } = open(1)
    entries[way]()
    await settled()
    expect(sheets).toEqual([expect.objectContaining({ name: 'clear-cache', icon: 'cache-clear', title: t('browser.vider-le-cache-question', { host: 'site.example' }), buttons: ['Vider et actualiser', 'Annuler'], defaultId: 1, cancelId: 1 })])
    // Designer's choice 2: no « Ne plus demander » box, the question is asked every time.
    expect(sheets[0]).not.toHaveProperty('check')
    expect(cleared).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it.each(WAYS)('%s: clears and reloads on « Vider et actualiser »', async (way) => {
    const { entries, cleared, reload } = open(0)
    entries[way]()
    await settled()
    expect(cleared).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // The words of the designer's board (PB05): the button says both things it does, and the line says what stays.
  it.each([
    ['fr', 'Vider et actualiser', 'Annuler', 'La page sera actualisée. Vos cookies et vos identifiants sont gardés.'],
    ['en', 'Clear and reload', 'Cancel', 'The page will be reloaded. Your cookies and sign-ins are kept.'],
    ['es', 'Vaciar y recargar', 'Cancelar', 'La página se recargará. Se conservan sus cookies e inicios de sesión.']
  ] as const)('says in %s what the button does and what is kept', async (language, confirm, cancel, detail) => {
    setLanguage(language)
    try {
      const { nav, sheets } = open(1)
      nav()
      await settled()
      expect(sheets).toEqual([expect.objectContaining({ lines: [detail, t('browser.vider-le-cache-taille', { size: formatBytes(3 * 1024 * 1024) })], buttons: [confirm, cancel], defaultId: 1, cancelId: 1 })])
    } finally {
      setLanguage('fr')
    }
  })

  it('says no size for a private tab, a private window or a container: their context has no profile to count', async () => {
    const { nav, sheets } = open(1, () => EphemeralScope.prototype.countProfileData.call(null))
    nav()
    await settled()
    expect(sheets).toEqual([expect.objectContaining({ lines: [t('browser.vider-le-cache-detail')] })])
  })

  it('asks all the same, without a size, when the cache cannot be measured', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { nav, sheets } = open(1, async () => Promise.reject(new Error('unreadable')))
    nav()
    await settled()
    expect(sheets).toEqual([expect.objectContaining({ lines: [t('browser.vider-le-cache-detail')] })])
    expect(warn).toHaveBeenCalledWith('[cache] cannot measure the cache of the profile:', expect.any(Error))
    warn.mockRestore()
  })

  it('asks with the box of the system when the window cannot draw the question', async () => {
    const { nav, cleared } = open(null)
    nav()
    await settled()
    expect(box.asked).toEqual([expect.objectContaining({ buttons: ['Vider et actualiser', 'Annuler'], defaultId: 1, cancelId: 1 })])
    expect(box.asked[0]).not.toHaveProperty('checkboxLabel')
    expect(cleared).not.toHaveBeenCalled()
  })

  it('is asked once while it waits for its answer', async () => {
    let answer: (response: number) => void = () => undefined
    const { nav, cleared, sheets } = open(new Promise<number>((resolve) => (answer = resolve)))
    nav()
    nav()
    answer(0)
    await settled()
    expect(sheets).toHaveLength(1)
    expect(box.asked).toEqual([])
    expect(cleared).toHaveBeenCalledTimes(1)
  })

  it('clears nothing when the tab shows another site by the time it is answered', async () => {
    let answer: (response: number) => void = () => undefined
    const { nav, cleared, goTo } = open(new Promise<number>((resolve) => (answer = resolve)))
    nav()
    goTo('https://other.example/')
    answer(0)
    await settled()
    expect(cleared).not.toHaveBeenCalled()
  })
})
