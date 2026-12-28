// The quit installed by main() (shell/quit-flow.ts), run on a stand-in of Electron's `app` that calls the handlers in the order they were
// registered, as Electron does: the order is the point.

import { SYSTEM_QUIT_DEADLINE_MS } from '@shared/quit-decision'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { QUIT_CLEAR_TIMEOUT_MS, installQuitFlow, prepareQuitForUpdate, type QuitFlowDeps } from './quit-flow'
import { UpdateInstaller } from './app-update'
import { PageIndexBook } from '../page-index'
import { setDrawnMenus, type DrawnMenus } from './drawn-menu'

vi.mock('electron', () => ({ autoUpdater: {}, BrowserWindow: {}, dialog: {}, shell: {} }))

type Handler = (event: { preventDefault(): void; defaultPrevented: boolean }) => void

function setup(options: { warn?: boolean; clearOnQuit?: boolean; clearAll?: boolean; smoke?: boolean; answer?: { response: number; checkboxChecked?: boolean }; clear?: () => Promise<string[]>; privateTabs?: number; sharedPrivateTabs?: number; restart?: boolean; noAnswer?: boolean; pageIndex?: PageIndexBook; copyFails?: boolean; askSheet?: QuitFlowDeps['askSheet']; unsentPages?: QuitFlowDeps['unsentPages']; platform?: NodeJS.Platform; downloads?: number } = {}) {
  const calls: string[] = []
  const handlers: Record<string, Handler[]> = { 'before-quit': [], 'will-quit': [] }
  const windowsMade: Array<(event: unknown, window: EventEmitter) => void> = []
  const mainWindow = new EventEmitter()
  const app = {
    on: (name: string, handler: Handler) => (name === 'browser-window-created' ? windowsMade.push(handler as never) : handlers[name]!.push(handler)),
    quit: () => calls.push('app.quit'),
    exit: (code: number) => calls.push(`app.exit ${code}`),
    focus: vi.fn()
  }
  /** Emits an event as Electron does: one event object, every handler in order; answers whether one of them held the quit. */
  const emit = (name: 'before-quit' | 'will-quit'): boolean => {
    const event = { defaultPrevented: false, preventDefault: () => (event.defaultPrevented = true) }
    for (const handler of handlers[name]!) handler(event)
    return event.defaultPrevented
  }
  const signals = new Map<string, () => void>()
  const proc = { on: (signal: string, listener: () => void) => signals.set(signal, listener), off: (signal: string) => signals.delete(signal) }
  const power = { on: vi.fn(), off: vi.fn() }
  let state: SidebarState = createInitialState({ now: 1, newId: () => 'x' })
  state = { ...state, settings: { ...state.settings, warnBeforeQuitting: options.warn ?? true, siteDataClearOnCloseEnabled: true, siteDataClearOnClose: options.clearOnQuit ? ['shop.example'] : [], siteDataClearOnQuit: (options.clearOnQuit ?? false) || (options.clearAll ?? false), siteDataClearOnQuitAll: options.clearAll ?? false } }
  if (options.sharedPrivateTabs) state = { ...state, tabs: Array.from({ length: options.sharedPrivateTabs }, (_, i) => ({ id: `s${i}`, spaceId: 'elsewhere', url: 'https://example.org/', title: '', pinned: false, private: true as const, createdAt: 1, lastActiveAt: 1 })) as SidebarState['tabs'] }
  const store = { get: () => state, flush: () => calls.push('store.flush'), dispatch: vi.fn() }
  const win = { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false }
  const windowManager = {
    list: () => [{ id: 'main', win, browser: { snapshot: () => ({ downloads: Array.from({ length: options.downloads ?? 0 }, () => ({ state: 'progressing' })) }) } }],
    privateWindows: () => (options.privateTabs ? [{ store: { get: () => ({ tabs: Array.from({ length: options.privateTabs! }, (_, i) => ({ id: `p${i}`, kind: 'private' })) }) } }] : []),
    focused: () => ({ id: 'main' }),
    markQuitting: () => calls.push('markQuitting')
  }
  const dialog = {
    showMessageBox: vi.fn(async (..._args: unknown[]) => {
      if (options.noAnswer) throw new Error('no box')
      return options.answer ?? { response: 1, checkboxChecked: false }
    })
  }
  const restart = { pending: () => options.restart === true, question: vi.fn() }
  let confirmed = false
  const marker = join(mkdtempSync(join(tmpdir(), 'quit-flow-')), 'clear-on-quit.pending')
  const clear = vi.fn(options.clear ?? (async () => []))
  const deps = {
    app,
    platform: options.platform ?? 'darwin',
    dialog,
    proc,
    power,
    store,
    history: { flush: () => calls.push('history.flush') },
    pageIndex: options.pageIndex ?? { flush: () => calls.push('pageIndex.flush') },
    engine: { flushDownloadResume: () => calls.push('engine.flushDownloadResume'), flushStrictTransport: () => calls.push('engine.flushStrictTransport') },
    windowManager,
    browser: { clearSitesOnQuit: clear },
    smoke: options.smoke ?? false,
    ...(options.restart !== undefined ? { restart } : {}),
    ...(options.askSheet ? { askSheet: options.askSheet } : {}),
    ...(options.unsentPages ? { unsentPages: options.unsentPages } : {}),
    quitClearMarker: marker,
    mainWindow,
    saveWindows: () => calls.push('saveWindows'),
    saveScrollPositions: () => calls.push('saveScrollPositions'),
    copyOnExit: () => {
      calls.push('copyOnExit')
      if (options.copyFails) throw new Error('disk full')
    },
    markCleanExit: () => calls.push('markCleanExit'),
    confirmed: () => confirmed,
    confirm: () => {
      confirmed = true
      calls.push('confirm')
    }
  } as unknown as QuitFlowDeps
  const systemQuit = installQuitFlow(deps)
  const makeWindow = (): EventEmitter => {
    const made = new EventEmitter()
    for (const listener of windowsMade) listener({}, made)
    return made
  }
  return { calls, handlers, emit, mainWindow, makeWindow, signals, power, store, dialog, restart, marker, clear, systemQuit, deps, isConfirmed: () => confirmed }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the quit main() installs', () => {
  // A menu lives in a view laid over the window's: left open, it stays above the question and is still there after « Annuler ».
  it.each([
    ['drawn by Lucium', async () => ({ response: 1, checked: false })],
    ['the box of the system', undefined]
  ] as const)('closes the menu on screen before the question of the quit (%s)', (_name, askSheet) => {
    const order: string[] = []
    setDrawnMenus({ close: (dismissed: boolean) => order.push(`menu.close ${dismissed}`) } as unknown as DrawnMenus)
    const t = setup(askSheet ? { askSheet: () => (order.push('question'), askSheet()) } : {})
    if (!askSheet) t.dialog.showMessageBox.mockImplementation(async () => (order.push('question'), { response: 1, checkboxChecked: false }))
    t.emit('before-quit')
    setDrawnMenus(null)
    expect(order).toEqual(['menu.close false', 'question'])
  })

  it('starts the watch of a quit the system asks for on the real signals and the shutdown of the system, and lets go of them on will-quit', () => {
    const t = setup()
    expect([...t.signals.keys()]).toEqual(['SIGTERM', 'SIGINT', 'SIGHUP'])
    expect(t.power.on).toHaveBeenCalledWith('shutdown', expect.any(Function))
    t.emit('will-quit')
    expect(t.signals.size).toBe(0)
    expect(t.power.off).toHaveBeenCalledWith('shutdown', expect.any(Function))
  })

  it('writes the state, the history and the hosts held to strict transport security once more on will-quit, after the watch is let go', () => {
    const t = setup()
    expect(t.handlers['will-quit']).toHaveLength(2)
    t.emit('will-quit')
    // The sign of a clean exit goes last: a crash before the writes are done leaves it, and the next launch offers « Reprendre où vous en étiez ? ».
    expect(t.calls).toEqual(['store.flush', 'history.flush', 'pageIndex.flush', 'engine.flushStrictTransport', 'markCleanExit'])
  })

  it('writes everything within the end of a Windows session, which has no before-quit nor will-quit, and neither quits nor asks', () => {
    const t = setup({ clearOnQuit: true })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    t.mainWindow.emit('session-end', { reasons: ['shutdown'] })
    expect(t.calls).toEqual(['store.flush', 'history.flush', 'pageIndex.flush', 'engine.flushDownloadResume', 'engine.flushStrictTransport', 'saveWindows', 'saveScrollPositions', 'copyOnExit', 'markCleanExit'])
    // The erasure "à la fermeture" is not run (the process is ended on return): the next launch does it.
    expect(existsSync(t.marker)).toBe(true)
    expect(t.clear).not.toHaveBeenCalled()
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
    // Nothing holds the shutdown of the system.
    expect(t.mainWindow.listenerCount('query-session-end')).toBe(0)
    t.systemQuit.stop()
  })

  it('writes once when every window says the Windows session ends, a window made later included', () => {
    const t = setup()
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const other = t.makeWindow()
    // The main window may be gone: a window made later is enough.
    other.emit('session-end', { reasons: ['logoff'] })
    expect(t.calls).toContain('store.flush')
    t.mainWindow.emit('session-end', { reasons: ['logoff'] })
    expect(t.calls.filter((call) => call === 'store.flush')).toHaveLength(1)
    expect(existsSync(t.marker)).toBe(false)
    t.systemQuit.stop()
  })

  it('ends the run cleanly even when the copy of the session fails at the end of a Windows session, and says it', () => {
    const t = setup({ copyFails: true })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    t.mainWindow.emit('session-end', { reasons: ['shutdown'] })
    expect(t.calls.at(-1)).toBe('markCleanExit')
    expect(said).toHaveBeenCalledWith('[quit] the copy of the session could not be made before the Windows session ended:', 'disk full')
    t.systemQuit.stop()
  })

  it('a quit of the system that does not finish in time saves again, makes the copy of the session, and ends the process', () => {
    vi.useFakeTimers()
    const t = setup()
    t.signals.get('SIGTERM')!()
    t.calls.length = 0
    vi.advanceTimersByTime(SYSTEM_QUIT_DEADLINE_MS)
    expect(t.calls).toEqual(['store.flush', 'history.flush', 'pageIndex.flush', 'engine.flushDownloadResume', 'engine.flushStrictTransport', 'copyOnExit', 'markCleanExit', 'app.exit 0'])
    t.systemQuit.stop()
  })

  it('a signal of the system saves everything and quits without any question', () => {
    const t = setup()
    t.signals.get('SIGTERM')!()
    expect(t.calls).toEqual(['store.flush', 'history.flush', 'pageIndex.flush', 'engine.flushDownloadResume', 'engine.flushStrictTransport', 'app.quit'])
    expect(t.emit('before-quit')).toBe(false)
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
    expect(t.calls.at(-1)).toBe('markQuitting')
    t.systemQuit.stop()
  })

  it('asks "Quitter Lucium ?" once, holds the quit meanwhile, and quits on the answer Quitter', async () => {
    const t = setup({ answer: { response: 0, checkboxChecked: true } })
    expect(t.emit('before-quit')).toBe(true)
    // A second ⌘Q while the question is open asks nothing more.
    expect(t.emit('before-quit')).toBe(true)
    expect(t.dialog.showMessageBox).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(t.calls).toEqual(['confirm', 'app.quit'])
    expect(t.store.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { warnBeforeQuitting: false } })
    // The quit that follows goes ahead.
    expect(t.emit('before-quit')).toBe(false)
    expect(t.calls.at(-1)).toBe('markQuitting')
  })

  it('on macOS, takes the focus for the question, again at a second Quitter while it waits: a background application would ask unseen', () => {
    const t = setup({ askSheet: () => new Promise<never>(() => undefined) })
    t.emit('before-quit')
    t.emit('before-quit')
    expect(vi.mocked(t.deps.app.focus).mock.calls).toEqual([[{ steal: true }], [{ steal: true }]])
  })

  it('takes no focus for a quit that asks nothing, nor on the other systems', () => {
    const silent = setup({ warn: false })
    silent.emit('before-quit')
    expect(silent.deps.app.focus).not.toHaveBeenCalled()
    const linux = setup({ platform: 'linux' })
    linux.emit('before-quit')
    expect(linux.deps.app.focus).not.toHaveBeenCalled()
  })

  it('draws the question in red when quitting loses something, with « Annuler » as the default button', () => {
    const askSheet = vi.fn(() => Promise.resolve({ response: 1, checked: false }))
    const t = setup({ askSheet, privateTabs: 2 })
    t.emit('before-quit')
    expect(askSheet).toHaveBeenCalledWith('main', expect.objectContaining({ name: 'quit', tone: 'destroy', defaultId: 1, cancelId: 1 }))
  })

  it('asks in the dialog of the window that can be seen, without the box of the system, and takes « Ne plus demander » from it', async () => {
    const askSheet = vi.fn(() => Promise.resolve({ response: 0, checked: true }))
    const t = setup({ askSheet })
    expect(t.emit('before-quit')).toBe(true)
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(askSheet).toHaveBeenCalledWith('main', expect.objectContaining({ name: 'quit', tone: 'question', buttons: ['Quitter', 'Annuler'], check: 'Ne plus demander' }))
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
    expect(t.store.dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { warnBeforeQuitting: false } })
  })

  it('asks with the box of the system when the window cannot show the dialog', async () => {
    const t = setup({ askSheet: () => null, answer: { response: 0 } })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(t.dialog.showMessageBox).toHaveBeenCalled()
  })

  it('stays open on the answer Annuler, and asks again at the next quit', async () => {
    const t = setup({ answer: { response: 1 } })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.dialog.showMessageBox).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(t.calls).toEqual([])
    t.emit('before-quit')
    expect(t.dialog.showMessageBox).toHaveBeenCalledTimes(2)
  })

  it('does not erase the sites while the question holds the quit: the erasure handler comes after it and sees the quit held', () => {
    const t = setup({ clearOnQuit: true })
    t.emit('before-quit')
    expect(t.clear).not.toHaveBeenCalled()
    expect(existsSync(t.marker)).toBe(false)
  })

  it('erases the listed sites before quitting, with a marker that stays until the erasure is whole', async () => {
    let finish: (failed: string[]) => void = () => undefined
    const t = setup({ warn: false, clearOnQuit: true, clear: () => new Promise((resolve) => (finish = resolve)) })
    expect(t.emit('before-quit')).toBe(true)
    expect(t.clear).toHaveBeenCalledTimes(1)
    expect(existsSync(t.marker)).toBe(true)
    finish([])
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(existsSync(t.marker)).toBe(false)
    expect(t.isConfirmed()).toBe(true)
    // The quit that follows is not held again.
    expect(t.emit('before-quit')).toBe(false)
    expect(t.clear).toHaveBeenCalledTimes(1)
  })

  it('« tous les sites » mode: holds the quit for the erasure even with an empty list, writes the marker and removes it once whole', async () => {
    let finish: (failed: string[]) => void = () => undefined
    const t = setup({ warn: false, clearAll: true, clear: () => new Promise((resolve) => (finish = resolve)) })
    expect(t.emit('before-quit')).toBe(true)
    expect(t.clear).toHaveBeenCalledTimes(1)
    expect(existsSync(t.marker)).toBe(true)
    finish([])
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(existsSync(t.marker)).toBe(false)
  })

  it('« tous les sites » mode: an incomplete erasure leaves the marker for the next launch', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const t = setup({ warn: false, clearAll: true, clear: async () => ['profile:default'] })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(existsSync(t.marker)).toBe(true)
    expect(error).toHaveBeenCalledWith('[quit] the data of some sites was not erased before quitting:', 'profile:default')
  })

  it('quits all the same when the erasure fails, says so, and leaves the marker for the next launch', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const t = setup({ warn: false, clearOnQuit: true, clear: async () => Promise.reject(new Error('boom')) })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(error).toHaveBeenCalledWith('[quit] cannot erase the data of the listed sites:', expect.any(Error))
    expect(existsSync(t.marker)).toBe(true)
  })

  it(`does not wait more than ${QUIT_CLEAR_TIMEOUT_MS / 1000} s for a site that does not answer`, async () => {
    vi.useFakeTimers()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const t = setup({ warn: false, clearOnQuit: true, clear: () => new Promise(() => undefined) })
    t.emit('before-quit')
    await vi.advanceTimersByTimeAsync(QUIT_CLEAR_TIMEOUT_MS - 1)
    expect(t.calls).not.toContain('app.quit')
    await vi.advanceTimersByTimeAsync(1)
    expect(t.calls).toContain('app.quit')
    expect(error).toHaveBeenCalledWith('[quit] the data of some sites was not erased before quitting:', '(délai dépassé)')
  })

  it('does not hold a quit the system asks for to erase the sites: the marker is written and the next launch erases', () => {
    const t = setup({ clearOnQuit: true })
    t.signals.get('SIGTERM')!()
    expect(t.emit('before-quit')).toBe(false)
    expect(t.clear).not.toHaveBeenCalled()
    expect(existsSync(t.marker)).toBe(true)
    t.systemQuit.stop()
  })

  it('erases nothing in an engine test run', () => {
    const t = setup({ warn: false, clearOnQuit: true, smoke: true })
    expect(t.emit('before-quit')).toBe(false)
    expect(t.clear).not.toHaveBeenCalled()
  })
})

describe('the index of the pages at a quit the system asks for', () => {
  const page = { url: 'https://example.org/late', title: 'Late', text: 'A page that gave its text while the quit was under way. '.repeat(5), at: 1 }
  const folder = () => mkdtempSync(join(tmpdir(), 'quit-index-'))
  const onDisk = (dir: string) => new PageIndexBook(dir).of('default').size()

  it('writes a page indexed after before-quit when the quit does not finish and the process is ended', () => {
    vi.useFakeTimers()
    const dir = folder()
    const book = new PageIndexBook(dir)
    const t = setup({ pageIndex: book })
    t.signals.get('SIGTERM')!()
    // main() flushes the index on before-quit; a page still alive behind a stuck quit may be indexed after that, and app.exit emits nothing more.
    book.of('default').add(page)
    vi.advanceTimersByTime(SYSTEM_QUIT_DEADLINE_MS)
    expect(t.calls).toContain('app.exit 0')
    expect(onDisk(dir)).toBe(1)
  })

  it('writes a page indexed while the windows closed, on will-quit', () => {
    const dir = folder()
    const book = new PageIndexBook(dir)
    const t = setup({ pageIndex: book })
    book.of('default').add(page)
    t.emit('will-quit')
    expect(onDisk(dir)).toBe(1)
  })

  it('ends the process all the same when the index cannot be written, and says so in the log', () => {
    vi.useFakeTimers()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const dir = folder()
    const book = new PageIndexBook(dir)
    const t = setup({ pageIndex: book })
    book.of('default').add(page)
    // A folder where the file goes: the write cannot be put in place.
    mkdirSync(join(dir, 'page-index.json'))
    t.signals.get('SIGTERM')!()
    vi.advanceTimersByTime(SYSTEM_QUIT_DEADLINE_MS)
    expect(t.calls).toContain('app.quit')
    expect(t.calls).toContain('app.exit 0')
    expect(error).toHaveBeenCalledWith('[page-index] page-index.json could not be written:', expect.any(Error))
  })
})

describe('the quit of « Installer et relancer » (autoUpdater.quitAndInstall)', () => {
  it('confirms the quit, marks the windows as closing for it and writes the state, before the windows close', () => {
    const t = setup({ warn: true })
    prepareQuitForUpdate(t.deps)
    expect(t.calls).toEqual(['confirm', 'markQuitting', 'store.flush', 'history.flush', 'engine.flushDownloadResume', 'engine.flushStrictTransport'])
    // `before-quit` comes after the windows closed: "Avertir avant de quitter" no longer holds it, and no box is hung from a window that is gone.
    expect(t.emit('before-quit')).toBe(false)
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
  })

  it('is what Electron’s before-quit-for-update runs, through the installer: the restart is not held by any question', () => {
    const t = setup({ warn: true })
    const updater = Object.assign(new EventEmitter(), {
      setFeedURL: () => undefined,
      checkForUpdates: () => undefined,
      quitAndInstall: () => void updater.emit('before-quit-for-update')
    })
    const installer = new UpdateInstaller({ feed: () => 'https://test.lucium.app/updates/darwin-arm64/feed.json', updater: () => updater, prepareQuit: () => prepareQuitForUpdate(t.deps), report: vi.fn() })
    void installer.download()
    updater.emit('update-downloaded')
    expect(t.isConfirmed()).toBe(false)
    installer.restart()
    expect(t.isConfirmed()).toBe(true)
    expect(t.emit('before-quit')).toBe(false)
  })

  it('still erases the sites listed for the quit, then quits by itself', async () => {
    vi.useFakeTimers()
    const t = setup({ warn: true, clearOnQuit: true })
    prepareQuitForUpdate(t.deps)
    expect(t.emit('before-quit')).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(t.clear).toHaveBeenCalledOnce()
    expect(t.calls).toContain('app.quit')
  })
})

describe('the restart asked from the notice of software rendering', () => {
  const warned = (t: ReturnType<typeof setup>) => t.dialog.showMessageBox.mock.calls[0]!.at(-1) as { detail: string; checkboxLabel?: string }

  it('asks before closing private tabs even with the question of ⌘Q switched off, with no « do not ask » box, and gives the restart up on « Annuler »', async () => {
    const t = setup({ warn: false, privateTabs: 2, restart: true })
    expect(t.emit('before-quit')).toBe(true)
    await vi.waitFor(() => expect(t.restart.question.mock.calls).toEqual([['shown'], ['cancelled']]))
    expect(warned(t).detail).toContain('privé')
    expect(warned(t).checkboxLabel).toBeUndefined()
    expect(t.calls).not.toContain('app.quit')
  })

  it('counts the private tabs of the normal windows too, in any space: a restart does not close them without asking', async () => {
    const t = setup({ warn: false, sharedPrivateTabs: 2, restart: true })
    expect(t.emit('before-quit')).toBe(true)
    await vi.waitFor(() => expect(t.restart.question.mock.calls).toEqual([['shown'], ['cancelled']]))
    expect(warned(t).detail).toContain('privé')
  })

  it('without a restart, the setting switched off still asks nothing about private tabs (⌘Q is unchanged)', () => {
    const t = setup({ warn: false, privateTabs: 2, restart: false })
    expect(t.emit('before-quit')).toBe(false)
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
  })

  it('a restart with no private tab follows the setting', () => {
    const t = setup({ warn: false, restart: true })
    expect(t.emit('before-quit')).toBe(false)
    expect(t.restart.question).not.toHaveBeenCalled()
  })

  it('says « go » when the question is answered with « Quitter », before the quit goes on', async () => {
    const t = setup({ restart: true, answer: { response: 0 } })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.calls).toContain('app.quit'))
    expect(t.restart.question.mock.calls).toEqual([['shown'], ['go']])
  })

  it('gives the restart up when the question could not be shown, and writes why', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const t = setup({ restart: true, noAnswer: true })
    t.emit('before-quit')
    await vi.waitFor(() => expect(t.restart.question.mock.calls).toEqual([['shown'], ['cancelled']]))
    expect(error).toHaveBeenCalledWith('[quit] the confirmation could not be shown:', expect.any(Error))
  })
})

describe('a quit while pages hold input not sent', () => {
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
  const two = async (): Promise<string[]> => ['journal.example', 'formulaire.example']

  it('asks with one sheet that lists them, « Revenir aux pages » by default, whatever « Avertir avant de quitter » says', async () => {
    const askSheet = vi.fn(async (..._args: unknown[]) => ({ response: 1, checked: false }))
    const t = setup({ warn: false, unsentPages: two, askSheet })
    expect(t.emit('before-quit')).toBe(true)
    await settle()
    expect(askSheet).toHaveBeenCalledWith('main', expect.objectContaining({ name: 'unsent', title: '2 pages ont des saisies non enregistrées', lines: ['journal.example', 'formulaire.example'], buttons: ['Quitter Lucium', 'Revenir aux pages'], cancelId: 1, defaultId: 1 }))
    expect(t.isConfirmed()).toBe(false)
    expect(t.calls).not.toContain('app.quit')
  })

  it('quits on « Quitter Lucium »', async () => {
    const t = setup({ unsentPages: two, askSheet: async () => ({ response: 0, checked: false }) })
    t.emit('before-quit')
    await settle()
    expect(t.calls).toEqual(['app.quit'])
    // Nothing else is lost: the generic question of ⌘Q is not asked on top of the sheet.
    expect(t.emit('before-quit')).toBe(false)
    expect(t.calls).toEqual(['app.quit', 'confirm', 'markQuitting'])
    expect(t.dialog.showMessageBox).not.toHaveBeenCalled()
  })

  it.each([
    ['a download in progress', { downloads: 1 }, 'Téléchargements'],
    ['private tabs', { privateTabs: 2 }, 'privé']
  ] as const)('still warns of %s after « Quitter Lucium » on the sheet, and quits only on a second yes', async (_name, loses, words) => {
    const askSheet = vi.fn<NonNullable<QuitFlowDeps['askSheet']>>(async () => ({ response: 0, checked: false }))
    const t = setup({ unsentPages: two, askSheet, ...('privateTabs' in loses ? { privateTabs: loses.privateTabs } : { downloads: loses.downloads }) })
    t.emit('before-quit')
    await settle()
    askSheet.mockImplementation(async () => ({ response: 1, checked: false }))
    expect(t.emit('before-quit')).toBe(true)
    await settle()
    expect(askSheet).toHaveBeenCalledTimes(2)
    const loss = askSheet.mock.calls[1]![1]
    expect([loss.title, ...loss.lines].join(' ')).toContain(words)
    // « Annuler » on the second sheet: still there, and the next Quit looks at the pages again.
    expect(t.calls).toEqual(['app.quit'])
    askSheet.mockImplementation(async () => ({ response: 0, checked: false }))
    t.emit('before-quit')
    await settle()
    expect(askSheet).toHaveBeenLastCalledWith('main', expect.objectContaining({ name: 'unsent' }))
    t.emit('before-quit')
    await settle()
    expect(t.emit('before-quit')).toBe(false)
  })

  it('holds a second Quit while the sheet is pending', async () => {
    const askSheet = vi.fn(() => new Promise<never>(() => undefined))
    const t = setup({ warn: false, unsentPages: two, askSheet })
    t.emit('before-quit')
    await settle()
    expect(t.emit('before-quit')).toBe(true)
    expect(askSheet).toHaveBeenCalledTimes(1)
  })

  it('goes on to the usual rule when a single page holds input, and looks again at the next Quit', async () => {
    const unsentPages = vi.fn(async () => ['journal.example'])
    const t = setup({ warn: false, unsentPages })
    t.emit('before-quit')
    await settle()
    expect(t.calls).toEqual(['app.quit'])
    expect(t.emit('before-quit')).toBe(false)
    expect(unsentPages).toHaveBeenCalledTimes(1)
    t.emit('before-quit')
    expect(unsentPages).toHaveBeenCalledTimes(2)
  })

  it('asks nothing about the pages of a quit the system asks for', () => {
    const unsentPages = vi.fn(two)
    const t = setup({ unsentPages })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    t.signals.get('SIGTERM')!()
    t.emit('before-quit')
    expect(unsentPages).not.toHaveBeenCalled()
  })
})
