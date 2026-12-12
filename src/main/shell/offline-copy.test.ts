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
import { OFFLINE_READ_LIMIT_MS } from './offline-copy-taker'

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
})

const URL_OF_PAGE = 'https://example.org/article'
const article = { title: 'Article', content: '<p>the words</p>', textLength: 500 }

interface Options {
  settings?: Partial<SidebarState['settings']>
  /** What the page answers; `'never'` for a page that does not. */
  answer?: unknown
  private?: boolean
  asleep?: boolean
}

function window(options: Options = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = reduce(createInitialState(ctx), { type: 'tab/open', url: URL_OF_PAGE, ...(options.private ? { private: true } : {}) }, ctx)
  state = { ...state, settings: { ...state.settings, readLaterOfflineCopy: true, ...options.settings } }
  let tabId = state.tabs[0]!.id
  const pages = new Map<string, unknown>()
  const toasts: string[] = []
  const read = vi.fn(() => (options.answer === 'never' ? new Promise(() => undefined) : Promise.resolve(options.answer === undefined ? { url: URL_OF_PAGE, article } : options.answer)))
  if (!options.asleep) pages.set(tabId, { readArticle: read })
  const fake = fakeBrowser({
    isPrivate: () => false,
    store: { get: () => state, root: () => ({ get: () => state }), dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
    pages,
    closedHistoryCtx: () => ctx,
    showToast: (message: string) => void toasts.push(message),
    openOverlay: () => undefined,
    announceReadLater: (id: string, before: SidebarState) => shell.announceReadLater!.call(fake.self, id, before),
    holdForOfflineCopy: (id: string) => shell.holdForOfflineCopy!.call(fake.self, id),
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
  return { save, open, read, toasts, state: () => state }
}

/** The answer of the page is taken and the saving made. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('saving a page with its offline copy', () => {
  it('reads the page before closing its tab, keeps the copy under the entry and says so', async () => {
    const w = window()
    w.save()
    expect(w.state().tabs).toHaveLength(1)
    await settled()
    expect(w.state().tabs).toHaveLength(0)
    const id = w.state().readLater[0]!.id
    expect(copies.read(id)?.article.content).toBe('<p>the words</p>')
    expect(w.toasts).toEqual([`${t('read-later.enregistre-dans-lire-plus-tard')} · ${t('read-later.copie-hors-ligne-gardee')}`])
  })

  it('reads the page once for a request made twice while it is read', async () => {
    const w = window()
    w.save()
    w.save()
    // The second request does not save the page ahead of the reading, which would close its tab without a copy.
    expect(w.state().tabs).toHaveLength(1)
    await settled()
    expect(w.read).toHaveBeenCalledTimes(1)
    expect(w.state().readLater).toHaveLength(1)
    expect(copies.ids()).toEqual([w.state().readLater[0]!.id])
  })

  it('takes no copy with the setting off, and saves at once', () => {
    const w = window({ settings: { readLaterOfflineCopy: false } })
    w.save()
    expect(w.read).not.toHaveBeenCalled()
    expect(w.state().tabs).toHaveLength(0)
    expect(copies.ids()).toEqual([])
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

  it('saves the page without a copy, and says so, when the page gives no article, moved meanwhile or is asleep', async () => {
    for (const options of [{ answer: null }, { answer: { url: 'https://example.org/elsewhere', article } }, { asleep: true }]) {
      const w = window(options)
      w.save()
      await settled()
      expect(w.state().readLater).toHaveLength(1)
      expect(w.toasts[0]).toContain(t('read-later.sans-copie-pas-d-article'))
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
    await vi.advanceTimersByTimeAsync(OFFLINE_READ_LIMIT_MS)
    expect(w.state().readLater).toHaveLength(1)
  })
})

describe('the requests of the list about the copies', () => {
  const made = (overrides: { isPrivate?: boolean; settings?: Partial<SidebarState['settings']>; space?: string } = {}) => {
    let n = 0
    const state = createInitialState({ now: 1, newId: () => `id${++n}` })
    copies.keep('listed', offlineCopyOf(URL_OF_PAGE, overrides.space ?? 's1', article)!)
    copies.keep('orphan', offlineCopyOf(URL_OF_PAGE, 's1', article)!)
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
