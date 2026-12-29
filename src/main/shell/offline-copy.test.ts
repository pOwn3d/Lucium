// Saving a page with its offline copy: the real `dispatch` of the shell on a stand-in, the real reducer and the real files, and the requests of the list.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { offlineCopyOf } from '@shared/offline-copy'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { OfflineCopies, setOfflineCopies } from '../offline-copies'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { handleOfflineCopyRequest } from './offline-copy-ipc'
import { MEASURE_LIMIT_MS, OFFLINE_READ_LIMIT_MS } from './offline-copy-taker'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let root: string
let copies: OfflineCopies
beforeEach(() => {
  setLanguage('fr')
  root = mkdtempSync(join(tmpdir(), 'lucium-offline-shell-'))
  copies = new OfflineCopies(join(root, 'copies'))
  setOfflineCopies(copies)
})
afterEach(() => {
  setOfflineCopies(null)
  rmSync(root, { recursive: true, force: true })
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const URL_OF_PAGE = 'https://example.org/article'
const article = { title: 'Article', content: '<p>the words</p>', textLength: 500 }

interface Options {
  settings?: Partial<SidebarState['settings']>
  /** What the page answers; `'never'` for a page that does not. */
  answer?: unknown
  private?: boolean
  asleep?: boolean
  /** The page is held by another window of the group. */
  elsewhere?: boolean
  engineFails?: boolean
}

function window(options: Options = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = reduce(createInitialState(ctx), { type: 'tab/open', url: URL_OF_PAGE, ...(options.private ? { private: true } : {}) }, ctx)
  state = { ...state, settings: { ...state.settings, readLaterOfflineCopy: true, ...options.settings } }
  let tabId = state.tabs[0]!.id
  const pages = new Map<string, unknown>()
  const engineCalls: string[] = []
  const toasts: string[] = []
  const read = vi.fn(() => (options.answer === 'never' ? new Promise(() => undefined) : Promise.resolve(options.answer === undefined ? { url: URL_OF_PAGE, article } : options.answer)))
  if (!options.asleep && !options.elsewhere) pages.set(tabId, { readArticle: read })
  const fake = fakeBrowser({
    isPrivate: () => false,
    store: { get: () => state, root: () => ({ get: () => state }), dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
    pages,
    group: [],
    engine: {
      clearProfileData: async (id: string) => {
        engineCalls.push(id)
        if (options.engineFails) throw new Error('busy')
      },
      deleteProfileData: async (id: string) => {
        engineCalls.push(id)
        if (options.engineFails) throw new Error('busy')
      }
    },
    ownerOf: () => (options.elsewhere ? { pages: new Map([[tabId, { readArticle: read }]]) } : fake.self),
    takesSharedContainers: () => false,
    eraseHistory: () => true,
    forgetSettingsOfSites: () => true,
    eraseProfileHistory: () => true,
    clearProfile: (...args: unknown[]) => shell.clearProfile!.call(fake.self, ...args),
    clearEverything: (scope: unknown) => shell.clearEverything!.call(fake.self, scope),
    closedHistoryCtx: () => ctx,
    showToast: (message: string) => void toasts.push(message),
    openOverlay: () => undefined,
    announceReadLater: (...args: unknown[]) => shell.announceReadLater!.call(fake.self, ...args),
    saveWithOfflineCopy: (id: string) => shell.saveWithOfflineCopy!.call(fake.self, id),
    dispatch: (action: Action) => shell.dispatch!.call(fake.self, action),
    offlineCopies: undefined,
    reopened: { begin: () => undefined, end: () => undefined },
    reopenedWithHistory: () => undefined,
    sidebarTrace: { during: (_cause: unknown, run: () => void) => run() },
    toolbarLine: () => '',
    systemDark: false
  })
  const save = () => shell.dispatch!.call(fake.self, { type: 'readlater/add', tabId })
  /** The same address in a new tab, whose page answers this. */
  const open = (answer: unknown) => {
    state = reduce(state, { type: 'tab/open', url: URL_OF_PAGE }, ctx)
    tabId = state.tabs.at(-1)!.id
    pages.set(tabId, { readArticle: () => Promise.resolve(answer) })
  }
  const act = (action: Action) => void (state = reduce(state, action, ctx))
  const run = (method: string, ...args: unknown[]) => shell[method]!.call(fake.self, ...args) as Promise<unknown>
  return { save, open, read, toasts, state: () => state, tabId, act, run, engineCalls, calls: () => fake.names() }
}

/** The answer of the page is taken and the saving made. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('saving a page with its offline copy', () => {
  it('makes the entry at once, closes the tab once the page is read, keeps the copy under the entry and says so', async () => {
    const w = window()
    w.save()
    expect(w.state().readLater.map((item) => item.url)).toEqual([URL_OF_PAGE])
    expect(w.state().tabs).toHaveLength(1)
    await settled()
    expect(w.state().tabs).toHaveLength(0)
    const id = w.state().readLater[0]!.id
    expect(copies.read(id)).toMatchObject({ spaceId: w.state().activeSpaceId, profileId: 'default', article: { content: '<p>the words</p>' } })
    expect(w.toasts).toEqual([`${t('read-later.enregistre-dans-lire-plus-tard')} · ${t('read-later.copie-hors-ligne-gardee')}`])
  })

  it('saves the page that was asked for when its tab goes elsewhere meanwhile, and leaves that tab open', async () => {
    const w = window({ answer: null })
    w.save()
    w.act({ type: 'tab/update', id: w.tabId, patch: { url: 'https://example.org/another' } })
    await settled()
    expect(w.state().readLater.map((item) => item.url)).toEqual([URL_OF_PAGE])
    expect(w.state().tabs.map((tab) => tab.url)).toEqual(['https://example.org/another'])
    expect(w.toasts[0]).toContain(t('read-later.sans-copie-page-non-lue'))
  })

  it('saves the page when its tab is closed meanwhile, and says so', async () => {
    const w = window({ answer: null })
    w.save()
    w.act({ type: 'tab/close', id: w.tabId })
    await settled()
    expect(w.state().readLater.map((item) => item.url)).toEqual([URL_OF_PAGE])
    expect(w.toasts[0]).toContain(t('read-later.enregistre-dans-lire-plus-tard'))
  })

  it('saves the page when the person goes to a locked space meanwhile', async () => {
    const lock = await import('../lock-service')
    const w = window()
    const from = w.state().activeSpaceId
    w.act({ type: 'space/create', name: 'Coffre', emoji: '🔒', hue: 200 })
    const locked = w.state().activeSpaceId
    w.act({ type: 'space/select', id: from })
    vi.spyOn(lock, 'getLockService').mockReturnValue({ lockedSpaces: () => [locked] } as never)
    w.save()
    w.act({ type: 'space/select', id: locked })
    await settled()
    expect(w.state().readLater.map((item) => item.url)).toEqual([URL_OF_PAGE])
    expect(w.state().tabs.filter((tab) => tab.url === URL_OF_PAGE)).toEqual([])
    expect(copies.ids()).toHaveLength(1)
  })

  it('reads the page another window of the group holds', async () => {
    const w = window({ elsewhere: true })
    w.save()
    await settled()
    expect(copies.ids()).toHaveLength(1)
  })

  it('writes nothing for an entry removed while its page was read', async () => {
    const w = window()
    w.save()
    w.act({ type: 'readlater/remove', id: w.state().readLater[0]!.id })
    await settled()
    expect(copies.ids()).toEqual([])
  })

  it('writes nothing for a page read before the data of a profile was erased', async () => {
    const w = window()
    w.save()
    copies.removeProfile('default')
    await settled()
    expect(copies.ids()).toEqual([])
    expect(w.toasts[0]).toContain(t('read-later.sans-copie-page-non-lue'))
  })

  it('closes no pinned tab', async () => {
    const w = window()
    w.act({ type: 'tab/pin', id: w.tabId })
    w.save()
    await settled()
    expect(w.state().tabs).toHaveLength(1)
    expect(copies.ids()).toHaveLength(1)
    // Closing a pinned tab puts its page to sleep: saving it must not.
    expect(w.calls()).not.toContain('destroyPage')
  })

  it('reads the page once for a request made twice while it is read', async () => {
    const w = window()
    w.save()
    w.save()
    // The second request does not close the tab ahead of the reading, which would lose the copy.
    expect(w.state().tabs).toHaveLength(1)
    await settled()
    expect(w.read).toHaveBeenCalledTimes(1)
    expect(w.state().readLater).toHaveLength(1)
    expect(copies.ids()).toEqual([w.state().readLater[0]!.id])
  })

  it('takes no copy with the setting off: the page is read for its reading time only, then closed', async () => {
    const w = window({ settings: { readLaterOfflineCopy: false }, answer: { url: URL_OF_PAGE, article: { ...article, textLength: 7920 } } })
    w.save()
    await vi.waitFor(() => expect(w.state().tabs).toHaveLength(0))
    expect(w.state().readLater[0]!.minutes).toBe(6)
    expect(copies.ids()).toEqual([])
  })

  it('gives no reading time to a page with no article, or one that answers for another address', async () => {
    for (const answer of [{ url: URL_OF_PAGE, article: null }, { url: 'https://example.org/other', article }]) {
      const w = window({ settings: { readLaterOfflineCopy: false }, answer })
      w.save()
      await vi.waitFor(() => expect(w.state().tabs).toHaveLength(0))
      expect(w.state().readLater[0]!.minutes).toBeUndefined()
    }
  })

  it('does not hold the tab for long when it only wants the reading time', async () => {
    vi.useFakeTimers()
    const w = window({ settings: { readLaterOfflineCopy: false }, answer: 'never' })
    w.save()
    await vi.advanceTimersByTimeAsync(MEASURE_LIMIT_MS)
    expect(w.state().tabs).toHaveLength(0)
    expect(MEASURE_LIMIT_MS).toBeLessThan(OFFLINE_READ_LIMIT_MS)
  })

  it('never reads a private tab', () => {
    const w = window({ private: true })
    w.save()
    expect(w.read).not.toHaveBeenCalled()
    expect(copies.ids()).toEqual([])
  })

  it('never reads a page of a space the lock keeps, unlocked or not, and says why there is no copy', () => {
    const w = window({ settings: { lockEnabled: true } })
    w.state().settings.lockedSpaces = [w.state().activeSpaceId]
    w.save()
    expect(w.read).not.toHaveBeenCalled()
    expect(copies.ids()).toEqual([])
    expect(w.toasts[0]).toContain(t('read-later.sans-copie-espace-verrouille'))
  })

  it('saves the page without a copy, and says why: no article, or a page that could not be read', async () => {
    for (const [options, why] of [
      [{ answer: { url: URL_OF_PAGE, article: null } }, 'read-later.sans-copie-pas-d-article'],
      [{ answer: null }, 'read-later.sans-copie-page-non-lue'],
      [{ answer: { url: 'https://example.org/elsewhere', article } }, 'read-later.sans-copie-page-non-lue'],
      [{ asleep: true }, 'read-later.sans-copie-page-non-lue']
    ] as const) {
      const w = window(options)
      w.save()
      await settled()
      expect(w.state().readLater).toHaveLength(1)
      expect(w.toasts[0]).toContain(t(why))
      expect(copies.ids()).toEqual([])
    }
  })

  it('does not say there is no copy when the page saved again gives none and the entry has one', async () => {
    const w = window()
    w.save()
    await settled()
    const id = w.state().readLater[0]!.id
    w.open(null)
    w.save()
    await settled()
    expect(copies.ids()).toEqual([id])
    expect(w.toasts[1]).toBe(t('read-later.deja-dans-lire-plus-tard'))
  })

  it('does not wait for a page longer than the limit', async () => {
    vi.useFakeTimers()
    const w = window({ answer: 'never' })
    w.save()
    await vi.advanceTimersByTimeAsync(OFFLINE_READ_LIMIT_MS - 1)
    expect(w.state().tabs).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(w.state().tabs).toHaveLength(0)
    expect(w.toasts[0]).toContain(t('read-later.sans-copie-page-non-lue'))
  })
})

describe('the requests of the list about the copies', () => {
  const made = (overrides: { isPrivate?: boolean; settings?: Partial<SidebarState['settings']>; space?: string } = {}) => {
    let n = 0
    const state = createInitialState({ now: 1, newId: () => `id${++n}` })
    copies.keep('listed', offlineCopyOf(URL_OF_PAGE, { spaceId: overrides.space ?? 's1', profileId: 'default' }, article)!)
    copies.keep('orphan', offlineCopyOf(URL_OF_PAGE, { spaceId: 's1', profileId: 'default' }, article)!)
    const deps = {
      state: () => ({ settings: { ...state.settings, readLaterOfflineCopy: true, ...overrides.settings }, readLater: [{ id: 'listed', url: URL_OF_PAGE, title: 'T', savedAt: 1 }] }),
      isPrivate: () => overrides.isPrivate === true,
      copies: () => copies
    }
    return (request: unknown) => handleOfflineCopyRequest(request, deps)
  }

  it('names and shows the copies of the entries of the list only', () => {
    const ask = made()
    expect(ask({ kind: 'list' })).toEqual({ ok: true, ids: ['listed'] })
    expect(ask({ kind: 'read', id: 'listed' })).toMatchObject({ ok: true, document: expect.stringContaining('the words') })
    expect(ask({ kind: 'read', id: 'orphan' })).toMatchObject({ ok: false })
    expect(ask({ kind: 'read', id: '../listed' })).toMatchObject({ ok: false })
    expect(ask(null)).toMatchObject({ ok: false })
  })

  it('gives nothing to a private window, nor with the setting off', () => {
    for (const ask of [made({ isPrivate: true }), made({ settings: { readLaterOfflineCopy: false } })]) {
      expect(ask({ kind: 'list' })).toEqual({ ok: true, ids: [] })
      expect(ask({ kind: 'read', id: 'listed' })).toMatchObject({ ok: false })
    }
  })

  it('does not show a copy of a space the lock keeps', () => {
    expect(made({ settings: { lockEnabled: true, lockedSpaces: ['s1'] } })({ kind: 'read', id: 'listed' })).toMatchObject({ ok: false })
  })
})

describe('erasing the data of a profile', () => {
  const kept = (options: Options = {}) => {
    const w = window(options)
    copies.keep('e1', offlineCopyOf(URL_OF_PAGE, { spaceId: w.state().activeSpaceId, profileId: 'default' }, article)!)
    copies.keep('e2', offlineCopyOf(URL_OF_PAGE, { spaceId: 'gone', profileId: 'travail' }, article)!)
    return w
  }

  it('erases its copies with « Tout effacer », the other profiles keeping theirs', async () => {
    const w = kept()
    await w.run('clearEverything', 'profile')
    expect(copies.ids()).toEqual(['e2'])
  })

  it('erases them with « Nouvelle identité »', async () => {
    const w = kept()
    await w.run('newIdentity', 'profile')
    expect(copies.ids()).toEqual(['e2'])
  })

  it('erases them when the profile is deleted', async () => {
    const w = kept()
    await w.run('deleteProfile', 'travail')
    expect(w.engineCalls).toEqual(['travail'])
    expect(copies.ids()).toEqual(['e1'])
  })

  it('erases them even when the engine cannot erase the session', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = kept({ engineFails: true })
    await expect(w.run('clearEverything', 'profile')).rejects.toThrow()
    await expect(w.run('deleteProfile', 'travail')).rejects.toThrow()
    expect(copies.ids()).toEqual([])
  })

  it('does not say the data is erased when a copy stayed', async () => {
    const w = kept()
    vi.spyOn(copies, 'remove').mockReturnValue(false)
    await expect(w.run('clearProfile', 'default')).rejects.toThrow(t('profile-erase.impossible-d-effacer-les-copies-hors-ligne'))
  })
})
