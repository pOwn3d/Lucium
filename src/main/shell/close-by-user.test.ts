// The close of a tab by the user (⌘W, a cross, a menu, a gesture): a page the user touched is asked first (its `beforeunload`), and a page that wants a
// confirmation is only left on the user's word. The real method of the class Browser on a stand-in; what the engine answers: engine/page-release.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TabCloseByUser } from '@shared/tab-close'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const box = vi.hoisted(() => ({ showMessageBox: vi.fn(async () => ({ response: 1 })) }))
vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({ dialog: box } as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

interface Given {
  touched?: boolean
  /** What the page answers to the close; an error is a question that could not be asked. */
  goes?: boolean | Error
  leaves?: boolean
  shown?: boolean
  frozen?: boolean
  fullscreen?: boolean
  overlay?: boolean
}

function closing({ touched = true, goes = true, leaves = false, shown = true, frozen = false, fullscreen = false, overlay = false }: Given = {}) {
  const page = {
    touched: () => touched,
    release: vi.fn(async (_options?: { keepShown?: boolean }) => {
      if (goes instanceof Error) throw goes
      return goes
    })
  }
  const done: string[] = []
  const pages = new Map([['draft', page]])
  const fields: Record<string, unknown> = {
    win: { id: 'window' },
    store: { get: () => ({ tabs: [{ id: 'draft', url: 'https://editor.example/new' }, { id: 'other', url: 'https://other.example/' }] }) },
    pages,
    visible: new Set(shown ? ['draft'] : []),
    frozen: new Set(frozen ? ['draft'] : []),
    fullscreenTab: fullscreen ? 'draft' : null,
    overlayRequest: overlay ? { panel: 'tabsearch' } : null,
    closeAsked: new Set<string>(),
    closeQueue: Promise.resolve(),
    dispatch: (action: { type: string; id: string }) => void done.push(`${action.type} ${action.id}`),
    thawPage: async () => void done.push('thaw'),
    leaveHtmlFullscreen: async () => void done.push('leave full screen'),
    askLeave: vi.fn(async () => leaves),
    mayClosePage: shell['mayClosePage']
  }
  const self = fakeBrowser(fields).self
  fields['leader'] = self
  fields['ownerOf'] = (id: string) => (pages.has(id) ? self : undefined)
  const close = (action: TabCloseByUser = { type: 'tab/archive', id: 'draft' }) => shell['closeByUser']!.call(self, action)
  return { close, done, page, pages, ask: fields['askLeave'] as ReturnType<typeof vi.fn> }
}

afterEach(() => {
  vi.restoreAllMocks()
  box.showMessageBox.mockClear()
})

describe('closing a tab by hand', () => {
  it('goes at once, without asking the page, when the user never touched it, and for a tab that has no page', () => {
    const w = closing({ touched: false })
    w.close()
    expect(w.done).toEqual(['tab/archive draft'])
    expect(w.page.release).not.toHaveBeenCalled()
    w.close({ type: 'tab/close', id: 'other' })
    expect(w.done).toEqual(['tab/archive draft', 'tab/close other'])
  })

  it('goes without a question when the page lets itself go; the page stays on screen while it is asked', async () => {
    const w = closing({ goes: true })
    w.close()
    expect(w.done).toEqual([])
    await settle()
    expect(w.page.release).toHaveBeenCalledExactlyOnceWith({ keepShown: true })
    expect(w.ask).not.toHaveBeenCalled()
    expect(w.done).toEqual(['tab/archive draft'])
  })

  it('asks the user when the page wants a confirmation, and keeps the tab on « Rester »', async () => {
    const w = closing({ goes: false, leaves: false })
    w.close()
    await settle()
    expect(w.ask).toHaveBeenCalledExactlyOnceWith('draft', 'editor.example')
    expect(w.done).toEqual([])
    // Asked again the next time.
    w.close()
    await settle()
    expect(w.ask).toHaveBeenCalledTimes(2)
  })

  it('closes the tab on « Quitter »', async () => {
    const w = closing({ goes: false, leaves: true })
    w.close()
    await settle()
    expect(w.done).toEqual(['tab/archive draft'])
  })

  it('shows a tab behind before it asks about it', async () => {
    const w = closing({ goes: false, shown: false })
    w.close()
    await settle()
    expect(w.done).toEqual(['tab/select draft'])
  })

  it('asks once for ⌘W pressed twice', async () => {
    const w = closing({ goes: false, leaves: true })
    w.close()
    w.close()
    await settle()
    expect(w.page.release).toHaveBeenCalledTimes(1)
    expect(w.done).toEqual(['tab/archive draft'])
  })

  it('asks with the box of the system when a panel is open over the window: the sheet would be refused, and the tab would stay without a word', async () => {
    const w = closing({ goes: false, overlay: true })
    box.showMessageBox.mockResolvedValueOnce({ response: 0 })
    w.close()
    await settle()
    expect(box.showMessageBox).toHaveBeenCalledTimes(1)
    expect(w.ask).not.toHaveBeenCalled()
    expect(w.done).toEqual(['tab/archive draft'])
  })

  it('runs a frozen page again, and takes a page out of full screen, before it is asked', async () => {
    const w = closing({ frozen: true, fullscreen: true })
    w.close()
    await settle()
    expect(w.done).toEqual(['leave full screen', 'thaw', 'tab/archive draft'])
  })

  it('keeps the tab, and says why in the log, when the page could not be asked', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const w = closing({ goes: new Error('engine gone') })
    w.close()
    await settle()
    expect(w.done).toEqual([])
    expect(error).toHaveBeenCalledWith(expect.stringContaining('the tab stays'), 'engine gone')
  })
})

describe('closing several tabs at once', () => {
  /** « a » and « b » were typed in and answer as given; « c » and « d » were not touched. */
  function group(answers: { a: boolean; b: boolean }, isPrivate = false) {
    const done: string[] = []
    const toasts: Array<{ message: string; undo: () => void }> = []
    let archive: Array<{ id: string }> = []
    const page = (touched: boolean, goes: boolean) => ({ touched: () => touched, release: vi.fn(async () => goes) })
    const pages = new Map([['a', page(true, answers.a)], ['b', page(true, answers.b)], ['c', page(false, true)]])
    const fields: Record<string, unknown> = {
      win: { id: 'window' },
      store: { get: () => ({ archive, tabs: ['a', 'b', 'c', 'd'].map((id) => ({ id, url: `https://${id}.example/` })) }) },
      pages,
      visible: new Set(['a', 'b', 'c']),
      frozen: new Set(),
      fullscreenTab: null,
      overlayRequest: null,
      closeAsked: new Set<string>(),
      closeQueue: Promise.resolve(),
      isPrivate: () => isPrivate,
      dispatch: (action: { type: string; id?: string; ids?: string[]; count?: number }) => {
        const ids = action.ids ?? (action.id === undefined ? [] : [action.id])
        archive = [...ids.map((id) => ({ id })), ...archive]
        done.push([action.type, ...ids, ...(action.count === undefined ? [] : [String(action.count)])].join(' '))
      },
      showToast: (message: string, action: { run: () => void }) => void toasts.push({ message, undo: action.run }),
      askLeave: vi.fn(async () => false),
      mayClosePage: shell['mayClosePage'],
      closeByUser: shell['closeByUser']
    }
    const self = fakeBrowser(fields).self
    fields['leader'] = self
    fields['ownerOf'] = (id: string) => (pages.has(id) ? self : undefined)
    return { close: (ids: string[]) => shell['closeTogetherByUser']!.call(self, ids), done, toasts }
  }

  it('closes them together at once when none was typed in', () => {
    const w = group({ a: true, b: true })
    w.close(['c', 'd'])
    expect(w.done).toEqual(['tabs/archive-many c d'])
  })

  it('asks the pages that were typed in first, keeps the one the user stays on, and one « Annuler » brings back every tab that left', async () => {
    const w = group({ a: true, b: false })
    w.close(['a', 'b', 'c', 'd'])
    expect(w.done).toEqual([])
    await settle()
    expect(w.done).toEqual(['tab/archive a', 'tabs/archive-many c d'])
    expect(w.toasts).toHaveLength(1)
    w.toasts[0]!.undo()
    expect(w.done.at(-1)).toBe('archive/restore-last 3')
  })

  it('closes each tab by itself in a private window, which knows no action on a group', () => {
    const w = group({ a: true, b: true }, true)
    w.close(['c', 'd'])
    expect(w.done).toEqual(['tab/archive c', 'tab/archive d'])
  })
})
