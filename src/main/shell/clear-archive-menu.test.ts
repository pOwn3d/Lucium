// Page › « Vider l'archive », through the real menus as main() installs them: greyed out in a private window and on an empty archive, and
// the click counts and empties the archive of the window in front, not the main window's. The question of « Tout effacer », asked by the same install, too.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'

interface Item { label?: string; enabled?: boolean; click?: (...args: unknown[]) => void; submenu?: Item[] }

const seen = vi.hoisted(() => ({ menu: [] as unknown[], boxes: [] as Array<{ win: unknown; detail: string }>, answer: 0 }))
vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = {
    app: { getLocale: () => 'fr', getVersion: () => '1.0.0', getPath: () => '/nowhere', on: () => {}, isDefaultProtocolClient: () => false },
    Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: (template: unknown[]) => void (seen.menu = template) },
    dialog: { showMessageBoxSync: (win: unknown, options: { detail: string }) => (seen.boxes.push({ win, detail: options.detail }), seen.answer) }
  }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
vi.mock('./about', () => ({ applyAboutPanel: () => {}, registerAboutIpc: () => {} }))

const { installAppMenus } = await import('./app-menu-wiring')
const { startClearEverything } = await import('./clear-everything')

/** Anything the wiring reaches and this test does not care about: callable, and every property is itself. */
const anything = (own: Record<string, unknown> = {}): never =>
  new Proxy(Object.assign(function () {}, own) as unknown as Record<string, unknown>, {
    get: (_, prop) => (prop in own ? own[prop as string] : typeof prop === 'symbol' || prop === 'then' ? undefined : anything()),
    apply: () => anything()
  }) as never

function windowWith(kind: 'main' | 'private', archived: number) {
  const base = createInitialState({ now: 1, newId: () => 'home' })
  const state: SidebarState = { ...base, archive: Array.from({ length: archived }, (_, index) => ({ id: `a${index}` }) as never) }
  const dispatched: unknown[] = []
  const store = { get: () => state, subscribe: () => () => {} }
  const browser = new Proxy({
    dispatch: (action: unknown) => void dispatched.push(action),
    menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false })
  } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => false) })
  return { kind, store, browser, win: { id: `${kind}-${archived}`, isDestroyed: () => false, isAlwaysOnTop: () => false }, dispatched }
}

/** Installs the menus with `front` focused, the main window being another one, and answers the entry. */
function entry(front: ReturnType<typeof windowWith>, main = windowWith('main', 5)): Item {
  installAppMenus({
    engine: anything({ listExtensions: () => [] }),
    lock: anything({ isAppLocked: () => false, isActive: () => false, view: () => undefined, lockedSpaces: () => [] }),
    little: anything({ count: () => 0 }),
    windowManager: anything({ focused: () => front, entries: () => [], list: () => [front], isMainAway: () => false, canReopenClosed: () => false, closedRevision: () => 0, reopenableClosed: () => [], namesKey: () => '' }),
    store: main.store as never,
    browser: main.browser as never,
    annotateShare: null as never,
    pageAnnotate: null as never,
    aboutWindow: anything(),
    taskManager: anything(),
    sessionStart: 0,
    restartWithoutExtensions: () => {}
  })
  const flat = (items: Item[]): Item[] => items.flatMap((item) => (item.submenu ? flat(item.submenu) : [item]))
  return flat(seen.menu as Item[]).find((item) => item.label === 'Vider l’Archive')!
}

beforeEach(() => {
  seen.boxes = []
  seen.answer = 0
})

describe('Page › Vider l’Archive', () => {
  it('is greyed out in a private window, even with an archive', () => {
    expect(entry(windowWith('private', 2)).enabled).toBe(false)
  })

  it('follows the archive of a normal window', () => {
    expect(entry(windowWith('main', 0)).enabled).toBe(false)
    expect(entry(windowWith('main', 2)).enabled).toBe(true)
  })

  it('counts and empties the archive of the window in front, not the main window’s', () => {
    const main = windowWith('main', 5)
    const second = windowWith('main', 2)
    entry(second, main).click!()
    expect(seen.boxes).toEqual([{ win: second.win, detail: expect.stringContaining('2') }])
    expect(second.dispatched).toEqual([{ type: 'archive/clear' }])
    expect(main.dispatched).toEqual([])
  })
})

describe('« Tout effacer » asked by the menus', () => {
  it('is drawn by the window in front as a destruction, in red', async () => {
    const front = windowWith('main', 0)
    const asked: Array<{ name: string; tone: string }> = []
    front.browser['askSheet'] = (content: { name: string; tone: string }) => {
      asked.push(content)
      return Promise.resolve({ response: 1, checked: false })
    }
    entry(front)
    expect(startClearEverything('everything')).toBe(true)
    // The quantities are counted before the question.
    await vi.waitFor(() => expect(asked).toHaveLength(1))
    expect(asked).toEqual([expect.objectContaining({ name: 'clear-all', tone: 'destroy' })])
  })
})

describe('the answer to « Tout effacer » asked by the menus', () => {
  it('starts on « Annuler », and hands the erasure the profiles the sheet announced', async () => {
    const front = windowWith('main', 0)
    const asked: Array<{ buttons: string[]; defaultId: number; cancelId: number; clear?: unknown }> = []
    const erased: unknown[][] = []
    front.browser['clearCounts'] = async () => ({ pages: { hour: 0, today: 0, week: 0, all: 1 }, cookieSites: 1, cacheBytes: 1, settingSites: 1 })
    front.browser['clearEverything'] = async (...args: unknown[]) => void erased.push(args)
    front.browser['showToast'] = () => {}
    front.browser['askSheet'] = (content: (typeof asked)[number]) => {
      asked.push(content)
      return Promise.resolve({ response: 0, checked: false, choice: { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: true } })
    }
    entry(front)
    startClearEverything('everything')
    await vi.waitFor(() => expect(erased).toHaveLength(1))
    expect(asked[0]!.clear).toBeDefined()
    expect([asked[0]!.defaultId, asked[0]!.cancelId, asked[0]!.buttons[asked[0]!.defaultId]]).toEqual([1, 1, 'Annuler'])
    expect([erased[0]![0], erased[0]![3]]).toEqual(['profile', ['default']])
  })
})

describe('« Nouvelle identité » asked by the menus', () => {
  it('hands the new identity the profiles the question announced', async () => {
    const front = windowWith('main', 0)
    const renewed = vi.fn(async (..._args: unknown[]) => {})
    front.browser['clearCounts'] = async () => ({ pages: { hour: 0, today: 0, week: 0, all: 1 }, cookieSites: 1, cacheBytes: 1, settingSites: 1 })
    front.browser['newIdentity'] = renewed
    front.browser['showToast'] = () => {}
    front.browser['askSheet'] = () => Promise.resolve({ response: 0, checked: false })
    entry(front)
    expect(startClearEverything('identity')).toBe(true)
    await vi.waitFor(() => expect(renewed).toHaveBeenCalledTimes(1))
    expect(renewed.mock.calls[0]![2]).toEqual(['default'])
  })
})
